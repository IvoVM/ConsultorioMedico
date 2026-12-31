import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ClinicService, PrivacyNoticeDto, MedicalRecordDto, MedicalRecordsService, errorMessage } from 'sdk';
import { UiButton, UiField, UiConsent, UiPhoneField, UiSkeleton, formatPhone, UiHelp } from 'ui';
import { firstValueFrom } from 'rxjs';
import { PatientForm, age, contactAgreementLabel, shortDate, toForm } from './models/patient-form';

@Component({
  imports: [FormsModule, RouterLink, UiHelp, UiButton, UiField, UiConsent, UiPhoneField, UiSkeleton],
  templateUrl: './patient-file.html',
})
export class PatientFilePage {
  private readonly recordsApi = inject(MedicalRecordsService);
  private readonly patientId = inject(ActivatedRoute).snapshot.paramMap.get('patientId') ?? '';
  readonly shortDate = shortDate;
  readonly today = new Date().toISOString().slice(0, 10);
  readonly temporaryPassword = signal<string>(history.state?.temporaryPassword ?? '');
  readonly copied = signal(false);
  readonly sections = [
    { id: 'identity', label: 'Datos personales' },
    { id: 'coverage', label: 'Cobertura' },
    { id: 'emergency', label: 'Contacto de emergencia' },
  ];

  readonly record = signal<MedicalRecordDto | null>(null);
  readonly form = signal<PatientForm | null>(null);
  readonly original = signal('');
  readonly error = signal('');
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly version = signal(0);
  readonly contactLabel = contactAgreementLabel;
  readonly verified = signal(false);
  readonly identityChange = computed(() => {
    this.version();
    const form = this.form();
    const record = this.record();
    return !!form && !!record && (form.documentNumber !== record.documentNumber || form.birthDate !== toForm(record).birthDate);
  });
  readonly onlyIdentity = computed(() => {
    this.version();
    const form = this.form();
    if (!form || !this.identityChange()) return false;
    const original: PatientForm = JSON.parse(this.original());
    return JSON.stringify({ ...form, documentNumber: original.documentNumber, birthDate: original.birthDate }) === this.original();
  });
  readonly contactAgreed = signal(false);
  // The contact changed from what is stored (or was never confirmed), so the admin has to confirm it again.
  readonly contactNeedsAgreement = computed(() => {
    this.version();
    const form = this.form();
    const record = this.record();
    if (!form || !record || this.onlyIdentity()) return false;
    if (!form.emergencyContact.trim() && !form.emergencyPhone.trim()) return false;
    const changed = form.emergencyContact.trim() !== (record.emergencyContact ?? '') || (formatPhone(form.emergencyPhone) ?? form.emergencyPhone.trim()) !== (record.emergencyPhone ?? '');
    return changed || !record.emergencyContactAgreedAt;
  });

  readonly dirty = computed(() => {
    this.version();
    const form = this.form();
    return !!form && JSON.stringify(form) !== this.original();
  });
  readonly age = computed(() => {
    this.version();
    const birthDate = this.form()?.birthDate;
    return birthDate ? age(birthDate) : null;
  });

  readonly notice = signal<PrivacyNoticeDto | null>(null);

  constructor() {
    inject(ClinicService).privacyNotice().subscribe({ next: (notice) => this.notice.set(notice) });
    void this.loadRecord();
  }

  touch() {
    this.version.update((value) => value + 1);
    this.saved.set(false);
  }

  goTo(id: string) {
    const section = document.getElementById(id);
    if (!section) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    section.querySelector<HTMLElement>('input:not([disabled]), textarea')?.focus({ preventScroll: true });
  }

  discard() {
    this.verified.set(false);
    this.form.set(JSON.parse(this.original()));
    this.touch();
  }

  async copyPassword() {
    const value = this.temporaryPassword();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }

  async save() {
    const form = this.form();
    if (!form) return;
    if (this.identityChange() && !this.verified()) {
      this.error.set('Verificá la documentación antes de corregir la ficha.');
      return;
    }
    const record = this.record();
    if (record && this.onlyIdentity()) {
      this.saving.set(true);
      this.error.set('');
      try {
        this.apply(await firstValueFrom(this.recordsApi.correctIdentity(this.patientId, {
          originalDocument: record.documentNumber, originalBirthDate: record.birthDate,
          documentNumber: form.documentNumber.trim(), birthDate: form.birthDate, identityVerified: this.verified(),
        })));
        this.saved.set(true);
        setTimeout(() => this.saved.set(false), 2600);
      } catch (error) {
        this.error.set(errorMessage(error));
      } finally {
        this.saving.set(false);
      }
      return;
    }
    const phone = formatPhone(form.phone);
    const emergencyPhone = form.emergencyPhone.trim() ? formatPhone(form.emergencyPhone) : '';
    if (!phone || emergencyPhone === null) {
      this.error.set('El teléfono no es válido.');
      return;
    }
    if (this.contactNeedsAgreement() && !this.contactAgreed()) {
      this.error.set('Confirmá con el paciente que su contacto de emergencia aceptó que lo llamemos.');
      return;
    }
    const next = { ...form, phone, emergencyPhone };
    this.form.set(next);
    this.saving.set(true);
    this.error.set('');
    try {
      this.apply(await firstValueFrom(this.recordsApi.saveMedicalRecord(this.patientId, { ...next, emergencyContactAgreed: this.contactNeedsAgreement() && this.contactAgreed() })));
      this.saved.set(true);
      setTimeout(() => this.saved.set(false), 2600);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  private async loadRecord() {
    try {
      this.apply(await firstValueFrom(this.recordsApi.medicalRecord(this.patientId)));
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }

  private apply(record: MedicalRecordDto) {
    const form = toForm(record);
    this.record.set(record);
    this.form.set(form);
    this.original.set(JSON.stringify(form));
    this.verified.set(false);
    this.contactAgreed.set(false);
    this.version.update((value) => value + 1);
  }
}
