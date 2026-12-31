import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import {
  AuthService, errorMessage, PrivacyDeskDto, PrivacyNoticeDto, PrivacyOrigin,
  PrivacyRequestDto, PrivacyRequestKind, PrivacyRequestState, RetentionDto,
} from 'sdk';
import { FechaPipe, privacyLabels, ToastService, UiButton, UiField, UiLegalText, UiModal } from 'ui';

@Component({
  imports: [FormsModule, RouterLink, FechaPipe, UiButton, UiField, UiLegalText, UiModal],
  templateUrl: './desk.html',
})
export class PrivacyDeskPage {
  private readonly api = inject(AuthService);
  private readonly toast = inject(ToastService);
  readonly labels = privacyLabels;
  readonly state = PrivacyRequestState;
  readonly kinds = Object.values(PrivacyRequestKind);
  readonly origins = [PrivacyOrigin.Reception, PrivacyOrigin.Email];
  readonly data = signal<PrivacyDeskDto | null>(null);
  readonly edition = signal<PrivacyNoticeDto | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly selected = signal<PrivacyRequestDto | null>(null);
  readonly review = signal<RetentionDto | null>(null);
  readonly intake = signal(false);
  tab = 'Solicitudes';
  applicant = '';
  detail = '';
  received = '';
  kind = PrivacyRequestKind.Access;
  origin = PrivacyOrigin.Reception;
  response = '';
  verified = false;
  evidence = '';
  next = '';

  constructor() { void this.load(); }

  async load() {
    await this.run(async () => this.data.set(await firstValueFrom(this.api.privacyDesk())));
  }

  close() {
    this.error.set('');
    this.intake.set(false);
    this.selected.set(null);
    this.review.set(null);
    this.response = this.applicant = this.detail = this.received = this.evidence = this.next = '';
    this.verified = false;
    this.kind = PrivacyRequestKind.Access;
    this.origin = PrivacyOrigin.Reception;
  }

  create() {
    return this.save(this.api.deskRequest({
      applicant: this.applicant, kind: this.kind, origin: this.origin, received: this.received || null, detail: this.detail,
    }));
  }

  answer(row: PrivacyRequestDto, state: PrivacyRequestState) {
    return this.save(this.api.reviewPrivacyRequest({ id: row.id, state, response: this.response, identityVerified: this.verified }));
  }

  record(row: RetentionDto) {
    return this.save(this.api.reviewRetention({ area: row.area, evidence: this.evidence, nextReview: this.next }));
  }

  async read(version: string) {
    await this.run(async () => this.edition.set(await firstValueFrom(this.api.deskEdition(version))));
  }

  private async save(call: Observable<void>) {
    await this.run(async () => {
      await firstValueFrom(call);
      this.close();
      this.toast.success('Cambios guardados', 'La operación quedó registrada.');
      this.data.set(await firstValueFrom(this.api.privacyDesk()));
    });
  }

  private async run(work: () => Promise<void>) {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    try { await work(); }
    catch (e) { this.error.set(errorMessage(e)); }
    finally { this.busy.set(false); }
  }
}
