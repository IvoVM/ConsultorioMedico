import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ClinicService, ControllerDetails, errorMessage } from 'sdk';
import { ToastService, UiButton, UiField, UiSkeleton } from 'ui';

@Component({
  selector: 'app-controller-form',
  imports: [FormsModule, UiButton, UiField, UiSkeleton],
  templateUrl: './controller-form.html',
})
export class ControllerForm {
  private readonly clinic = inject(ClinicService);
  private readonly toasts = inject(ToastService);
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
      this.draft.set(await firstValueFrom(this.clinic.controllerDetails()));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async save(form: NgForm) {
    const data = this.draft();
    if (!data || this.busy() || this.conflict()) return;
    if (form.invalid) {
      form.control.markAllAsTouched();
      this.error.set('Completá los datos obligatorios y revisá el formato del CUIT y del correo.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.clinic.saveControllerDetails(data));
      this.draft.set(result);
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
