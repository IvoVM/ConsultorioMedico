import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PrivacyOrigin, PrivacyRequestKind, AuthService, ClinicService, ConsentKind, PrivacyCenterDto, PrivacyNoticeDto, clinicaSession, errorMessage } from 'sdk';
import { UiLegalText, privacyLabels, FechaPipe, ToastService, UiButton, UiConsent, UiField, UiModal, UiPassword, UiSkeleton } from 'ui';
import { firstValueFrom } from 'rxjs';
import { AppRoute } from '../../app.routes.enum';
import { downloadFile } from '../clinical/models/clinical-labels';
import { consentChannelLabels, consentKindLabels } from './models/privacy-labels';

// The patient's rights over their data: what they agreed to, a copy of everything and closing the account.
@Component({
  imports: [FormsModule, RouterLink, UiLegalText, FechaPipe, UiButton, UiConsent, UiField, UiModal, UiPassword, UiSkeleton],
  templateUrl: './privacy.html',
})
export class PrivacyPage {
  private readonly auth = inject(AuthService);
  private readonly clinic = inject(ClinicService);
  private readonly toasts = inject(ToastService);
  readonly route = AppRoute;
  readonly consentKind = ConsentKind;
  readonly kindLabels = consentKindLabels;
  readonly channelLabels = consentChannelLabels;
  readonly center = signal<PrivacyCenterDto | null>(null);
  readonly notice = signal<PrivacyNoticeDto | null>(null);
  readonly labels = privacyLabels;
  readonly kinds = Object.values(PrivacyRequestKind);
  readonly edition = signal<PrivacyNoticeDto | null>(null);
  kind = PrivacyRequestKind.Access;
  detail = '';
  readonly accepted = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly closing = signal(false);
  password = '';

  constructor() {
    void this.load();
  }

  async accept() {
    const notice = this.notice();
    if (!notice || !this.accepted()) {
      this.error.set('Leé y aceptá los términos de uso.');
      return;
    }
    await this.run(async () => {
      this.center.set(await firstValueFrom(this.auth.acceptPrivacy({ privacyVersion: notice.version, termsAccepted: true, termsVersion: notice.termsVersion, origin: PrivacyOrigin.Web })));
      this.toasts.success('Términos aceptados', 'Quedó registrado con la fecha de hoy.');
    });
  }

  async withdraw() {
    await this.run(async () => {
      this.center.set(await firstValueFrom(this.auth.withdrawWhatsApp({ origin: PrivacyOrigin.Web })));
      this.toasts.success('WhatsApp desactivado', 'Retiraste el permiso para recibir avisos.');
    });
  }

  async submit() {
    if (!this.detail.trim()) return;
    await this.run(async () => {
      await firstValueFrom(this.auth.privacyRequest({ kind: this.kind, detail: this.detail.trim(), origin: PrivacyOrigin.Web }));
      this.detail = '';
      this.toasts.success('Solicitud enviada', 'Podés seguir la respuesta en esta página.');
      await this.load();
    });
  }

  hasEdition(version: string) {
    return /^[A-F0-9]{20}$/.test(version);
  }

  async readEdition(version: string) {
    await this.run(async () => this.edition.set(await firstValueFrom(this.auth.privacyEdition(version))));
  }

  async download() {
    await this.run(() => downloadFile(this.auth.myData(), 'mis-datos.json'));
  }

  async closeAccount() {
    if (!this.password) {
      this.error.set('Escribí tu contraseña para confirmar.');
      return;
    }
    await this.run(async () => {
      await firstValueFrom(this.auth.closeAccount({ password: this.password }));
      clinicaSession.clear();
      location.href = AppRoute.Ingreso;
    });
  }

  openClose() {
    this.error.set('');
    this.password = '';
    this.closing.set(true);
  }

  async load() {
    try {
      this.error.set('');
      const [center, notice] = await Promise.all([firstValueFrom(this.auth.privacyCenter()), firstValueFrom(this.clinic.privacyNotice())]);
      if (center.noticeVersion !== notice.version) throw new Error('Cambió el aviso. Volvé a cargar la página.');
      if (this.notice()?.version !== notice.version) this.accepted.set(false);
      this.notice.set(notice);
      this.center.set(center);
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }

  private async run(work: () => Promise<void>) {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    try {
      await work();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
