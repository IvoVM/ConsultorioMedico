import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ActivationDto, ClinicalService, HistoryStatusDto, errorMessage } from 'sdk';
import { UiButton, UiField } from 'ui';

@Component({
  selector: 'app-history-access',
  imports: [FormsModule, UiButton, UiField],
  templateUrl: './history-access.html',
})
export class HistoryAccess {
  private readonly clinical = inject(ClinicalService);
  private readonly destroy = inject(DestroyRef);
  readonly status = input.required<HistoryStatusDto>();
  readonly patientId = input('');
  readonly changed = output<void>();
  readonly busy = signal(false);
  readonly error = signal('');
  readonly issued = signal<ActivationDto | null>(null);
  readonly issuing = signal(false);
  verified = false;
  confirm = false;
  emergency = false;
  reason = '';
  code = '';

  async submit() {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    try {
      const patientId = this.patientId();
      const documentNumber = this.status().documentNumber ?? '';
      if (!patientId) {
        await firstValueFrom(this.clinical.activateHistory({ code: this.code.trim() }));
      } else if (!this.status().opened) {
        await firstValueFrom(this.clinical.openHistory({
          patientId, documentNumber, identityVerified: this.verified && !this.emergency,
          confirmCreation: this.confirm, emergencyReason: this.emergency ? this.reason.trim() : null,
        }));
      } else {
        const activation = await firstValueFrom(this.clinical.issueHistoryCode({
          patientId, documentNumber, identityVerified: this.verified,
        }));
        if (this.destroy.destroyed) return;
        this.issued.set(activation);
        this.verified = false;
        this.issuing.set(false);
        const timer = setTimeout(() => {
          if (this.issued() === activation) this.issued.set(null);
        }, 15 * 60 * 1000);
        this.destroy.onDestroy(() => clearTimeout(timer));
        return;
      }
      if (!this.destroy.destroyed) this.changed.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.code = '';
      this.busy.set(false);
    }
  }
}
