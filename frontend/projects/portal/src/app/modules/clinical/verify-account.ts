import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ClinicalService, LinkStatusDto, errorMessage } from 'sdk';
import { UiButton, UiField } from 'ui';

@Component({
  selector: 'app-verify-account',
  imports: [FormsModule, UiButton, UiField],
  templateUrl: './verify-account.html',
})
export class VerifyAccount {
  private readonly clinical = inject(ClinicalService);
  readonly appointmentId = input<string>();
  readonly patient = input<LinkStatusDto>();
  readonly linked = output<void>();
  readonly detail = signal<LinkStatusDto | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  code = '';
  verified = false;

  async show() {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    try {
      const id = this.appointmentId();
      const data = id ? await firstValueFrom(this.clinical.deskLinkStatus(id)) : this.patient();
      if (data && id === this.appointmentId()) this.detail.set(data);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  close() {
    this.detail.set(null);
    this.error.set('');
    this.verified = false;
    this.code = '';
  }

  async verify() {
    const patient = this.detail();
    if (!patient || this.busy() || !this.verified) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.clinical.activateHistory({
        patientId: patient.patientId, appointmentId: this.appointmentId(),
        documentNumber: patient.documentNumber, identityVerified: this.verified, code: this.code,
      }));
      this.detail.set({ ...patient, linked: true });
      this.linked.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.code = '';
      this.busy.set(false);
    }
  }
}
