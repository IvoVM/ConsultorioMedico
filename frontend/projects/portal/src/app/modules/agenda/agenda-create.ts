import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AgendaProfessionalDto, AgendaService, ClinicService, PatientLookupDto, PatientsService, PrivacyNoticeDto, errorMessage } from 'sdk';
import { SelectOption, ToastService, UiButton, UiConsent, UiField, UiPhoneField, UiIcon, UiModal, UiSelect, formatPhone, staffConsentLabel } from 'ui';
import { clock, dayTitle, inPast, isOverbook, isoAt } from './agenda-time';

enum CreateStep {
  Form = 'form',
  Review = 'review',
}

@Component({
  selector: 'agenda-create',
  imports: [FormsModule, UiButton, UiConsent, UiField, UiPhoneField, UiIcon, UiModal, UiSelect],
  templateUrl: './agenda-create.html',
})
export class AgendaCreate {
  private readonly agendaApi = inject(AgendaService);
  private readonly patientsApi = inject(PatientsService);
  private readonly toasts = inject(ToastService);
  private readonly clinic = inject(ClinicService);
  readonly notice = signal<PrivacyNoticeDto | null>(null);
  readonly informed = signal(false);
  readonly consentLabel = staffConsentLabel;

  readonly professional = input.required<AgendaProfessionalDto>();
  readonly day = input.required<string>();
  readonly start = input.required<number>();
  readonly created = output<void>();
  readonly closed = output<void>();

  readonly steps = CreateStep;
  readonly step = signal(CreateStep.Form);
  readonly patient = signal<PatientLookupDto | null>(null);
  readonly unknown = signal(false);
  readonly looking = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly typeId = signal('');

  documentNumber = '';
  firstName = '';
  lastName = '';
  phone = '';
  insurerId = '';
  memberNumber = '';

  readonly typeOptions = computed((): SelectOption[] => this.professional().types.map((type) => ({ value: type.id, label: `${type.name} · ${type.durationMinutes} min` })));
  readonly insurerOptions = computed((): SelectOption[] => [
    { value: '', label: 'Particular' },
    ...this.professional().insurers.map((insurer) => ({ value: insurer.id, label: insurer.name })),
  ]);
  readonly type = computed(() => this.professional().types.find((type) => type.id === this.typeId()) ?? null);
  readonly end = computed(() => this.start() + (this.type()?.durationMinutes ?? 0));
  readonly overbook = computed(() => isOverbook(this.professional(), this.start(), this.end()));
  readonly past = computed(() => inPast(this.day(), this.start()));
  readonly patientName = computed(() => {
    const found = this.patient();
    return found ? `${found.firstName} ${found.lastName}` : `${this.firstName.trim()} ${this.lastName.trim()}`.trim();
  });

  readonly clock = clock;
  readonly dayTitle = dayTitle;

  constructor() {
    queueMicrotask(() => {
      const types = this.professional().types;
      if (types.length === 1) this.typeId.set(types[0].id);
    });
  }

  async lookup() {
    const document = this.documentNumber.trim();
    this.patient.set(null);
    this.unknown.set(false);
    if (!document) return;
    this.looking.set(true);
    this.error.set('');
    try {
      this.patient.set(await firstValueFrom(this.patientsApi.patientByDocument(document)));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.unknown.set(true);
        if (!this.notice()) this.clinic.privacyNotice().subscribe({ next: (notice) => this.notice.set(notice) });
      } else {
        this.error.set(errorMessage(error));
      }
    } finally {
      this.looking.set(false);
    }
  }

  async review() {
    this.error.set('');
    if (!this.patient() && !this.unknown()) await this.lookup();
    if (!this.patient() && !this.unknown()) {
      this.error.set('Buscá al paciente por documento.');
      return;
    }
    if (this.unknown() && (!this.firstName.trim() || !this.lastName.trim())) {
      this.error.set('Cargá el nombre y el apellido del paciente.');
      return;
    }
    if (this.unknown() && !this.informed()) {
      this.error.set('Contale al paciente el aviso de privacidad y marcá que lo hiciste.');
      return;
    }
    if (!this.type()) {
      this.error.set('Elegí la prestación.');
      return;
    }
    if (this.insurerId && !this.memberNumber.trim()) {
      this.error.set('Con obra social, el número de afiliado es obligatorio.');
      return;
    }
    if (this.unknown()) {
      const phone = formatPhone(this.phone);
      if (phone === null) {
        this.error.set(this.phone.trim() ? 'El teléfono no es válido.' : 'El teléfono de contacto es obligatorio.');
        return;
      }
      this.phone = phone;
    }
    this.step.set(CreateStep.Review);
  }

  async create() {
    const type = this.type();
    if (!type) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.agendaApi.book({
        documentNumber: this.documentNumber.trim(),
        firstName: this.unknown() ? this.firstName.trim() : null,
        lastName: this.unknown() ? this.lastName.trim() : null,
        phone: this.unknown() ? this.phone : null,
        professionalId: this.professional().id,
        appointmentTypeId: type.id,
        start: isoAt(this.day(), this.start()),
        insurerId: this.insurerId || null,
        memberNumber: this.insurerId ? this.memberNumber.trim() : null,
        patientInformed: this.unknown() && this.informed(),
      }));
      this.toasts.success(this.overbook() ? 'Sobreturno creado' : 'Turno creado', `${this.patientName()} quedó a las ${clock(this.start())} con ${this.professional().name}.`);
      this.created.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
