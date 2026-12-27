import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ClinicService, ControllerDetails, errorMessage } from 'sdk';
import { ToastService, UiButton, UiField, UiSkeleton } from 'ui';
import { clinicName } from '../../clinic-name';

@Component({
  selector: 'app-controller-form',
  imports: [FormsModule, UiButton, UiField, UiSkeleton],
  templateUrl: './controller-form.html',
})
export class ControllerForm {
  private readonly clinic = inject(ClinicService);
  private readonly toasts = inject(ToastService);
  private stored?: ControllerDetails;
  readonly initial = input(false);
  readonly saved = output<void>();
  readonly draft = signal<ControllerDetails | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly conflict = signal(false);

  constructor() {
    void this.load();
  }

  async load() {
    this.busy.set(true);
    this.error.set('');
    this.conflict.set(false);
    this.draft.set(null);
    try {
      this.stored = await firstValueFrom(this.clinic.controllerDetails());
      this.draft.set({ ...this.stored });
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  reset(form: NgForm) {
    if (!this.stored) return;
    this.draft.set({ ...this.stored });
    form.resetForm(this.stored);
    this.error.set('');
  }

  async save(form: NgForm) {
    const data = this.draft();
    if (!data || this.busy() || this.conflict()) return;
    if (form.invalid || !data.clinicName.trim()) {
      form.control.markAllAsTouched();
      this.error.set(!data.clinicName.trim() ? 'Escribí el nombre de la clínica.' : 'Completá los datos obligatorios y revisá el CUIT y el correo.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.clinic.saveControllerDetails(data));
      this.stored = result;
      this.reset(form);
      clinicName.set(result.clinicName);
      this.toasts.success('Datos guardados', this.initial() ? 'El consultorio ya está habilitado.' : 'Actualizamos el aviso de privacidad.');
      this.saved.emit();
    } catch (error) {
      this.conflict.set((error as { status?: number }).status === 409);
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
