import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ActivationDto, ClinicalService, HistoryStatusDto, errorMessage } from 'sdk';
import { UiButton, UiField } from 'ui';
import { VerifyAccount } from './verify-account';

@Component({
  selector: 'app-history-access',
  imports: [FormsModule, UiButton, UiField, VerifyAccount],
  templateUrl: './history-access.html',
})
export class HistoryAccess {
  private readonly clinical = inject(ClinicalService);
  private readonly destroy = inject(DestroyRef);
  readonly status = input.required<HistoryStatusDto>();
  readonly patientId = input('');
  readonly changed = output<void>();
  readonly linked = output<HistoryStatusDto>();
  readonly busy = signal(false);
  readonly error = signal('');
  readonly issued = signal<ActivationDto | null>(null);
  verified = false;
  confirm = false;
  emergency = false;
  reason = '';
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destroy.onDestroy(() => this.hide());
  }

  hide() {
    clearTimeout(this.timer);
    this.issued.set(null);
  }

  async generate() {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    try {
      const result = await firstValueFrom(this.clinical.issueHistoryCode());
      if (this.destroy.destroyed) return;
      this.issued.set(result);
      this.timer = setTimeout(() => this.hide(), Math.max(0, Date.parse(result.expiresAt) - Date.now()));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  onLinked() {
    this.emergency = this.verified = this.confirm = false;
    this.reason = '';
    this.error.set('');
    this.linked.emit({ ...this.status(), linked: true, verified: true, canLink: false });
  }

  async open() {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    try {
      await firstValueFrom(this.clinical.openHistory({
        patientId: this.patientId(), documentNumber: this.status().documentNumber ?? '',
        identityVerified: this.verified && !this.emergency, confirmCreation: this.confirm,
        emergencyReason: this.emergency ? this.reason.trim() : null,
      }));
      if (!this.destroy.destroyed) this.changed.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
