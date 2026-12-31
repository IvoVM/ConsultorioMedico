import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PrivacyOrigin, AuthService, ClinicService, PrivacyNoticeDto, RegistrationCodeDto, VerificationChannel, SmsConsentSource, clinicaSession, errorMessage } from 'sdk';
import { AuthLabel, UiLegalText, UiAuthFrame, UiButton, UiConsent, UiField, UiPhoneField, UiPassword, UiPasswordRules, formatPhone, passwordIssue } from 'ui';
import { firstValueFrom } from 'rxjs';
import { readClinicName } from './clinic-name';
import { AppRoute } from '../../app.routes.enum';
import { AuthDraft, AuthFrom } from './auth-from';

@Component({
  imports: [FormsModule, RouterLink, UiLegalText, UiAuthFrame, UiButton, UiConsent, UiField, UiPhoneField, UiPassword, UiPasswordRules],
  templateUrl: './register.html',
})
export class RegisterPage {
  readonly label = AuthLabel;
  private readonly auth = inject(AuthService);
  private readonly clinic = inject(ClinicService);
  private readonly router = inject(Router);
  readonly clinicName = signal('Consultorio');
  documentNumber = '';
  firstName = '';
  lastName = '';
  phone = '';
  email = '';
  useSms = false;

  private get verification() {
    return {
      channel: this.useSms ? VerificationChannel.Sms : VerificationChannel.Email,
      email: this.useSms ? undefined : this.email.trim(),
    };
  }
  readonly paths = AppRoute;
  readonly fromRequest = signal(false);
  password = '';
  confirm = '';
  readonly error = signal('');
  readonly loading = signal(false);
  readonly notice = signal<PrivacyNoticeDto | null>(null);
  readonly whatsApp = signal(false);
  readonly termsAccepted = signal(false);
  readonly smsAccepted = signal(false);
  readonly challenge = signal<RegistrationCodeDto | null>(null);
  readonly remaining = signal(0);
  code = '';
  private readonly codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');
  private readonly firstNameInput = viewChild<ElementRef<HTMLInputElement>>('firstNameInput');
  private timer?: ReturnType<typeof setInterval>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
    void readClinicName(this.clinic).then((name) => this.clinicName.set(name));
    this.clinic.privacyNotice().subscribe({
      next: (notice) => {
        this.useSms = !notice.emailReady && notice.smsNoticeReady;
        this.notice.set(notice);
      },
      error: () => this.error.set(AuthLabel.RegistrationUnavailable),
    });
    const draft = this.router.currentNavigation()?.extras.info as AuthDraft | undefined;
    this.documentNumber = draft?.documentNumber ?? '';
    this.firstName = draft?.firstName ?? '';
    this.lastName = draft?.lastName ?? '';
    this.phone = draft?.phone ?? '';
    this.fromRequest.set(draft?.from === AuthFrom.Solicitud);
  }

  loginDraft(): AuthDraft {
    return { documentNumber: this.documentNumber, from: this.fromRequest() ? AuthFrom.Solicitud : undefined };
  }

  editDetails() {
    this.whatsApp.set(false);
    this.termsAccepted.set(false);
    this.error.set('');
    this.smsAccepted.set(false);
    this.challenge.set(null);
    this.password = this.confirm = this.code = '';
    clearInterval(this.timer);
    this.remaining.set(0);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => this.firstNameInput()?.nativeElement.focus({ preventScroll: true }));
  }

  private countdown(seconds: number) {
    const until = Date.now() + seconds * 1000;
    clearInterval(this.timer);
    this.remaining.set(seconds);
    this.timer = setInterval(() => {
      this.remaining.set(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
      if (!this.remaining()) clearInterval(this.timer);
    }, 1000);
  }

  async sendCode() {
    if (this.loading() || this.remaining()) return;
    this.error.set('');
    const notice = this.notice();
    const phone = formatPhone(this.phone);
    this.documentNumber = this.documentNumber.trim();
    if (!this.firstName.trim() || !this.lastName.trim()) return this.error.set('Completá tu nombre y apellido.');
    if (this.documentNumber.length < 6 || this.documentNumber.length > 20) return this.error.set('Revisá el documento.');
    if (!phone) return this.error.set('Ingresá un celular válido con código de área.');
    if (!notice || !this.termsAccepted()) return this.error.set('Leé y aceptá los términos y condiciones para continuar.');

    if (this.useSms ? !notice.smsNoticeReady : !notice.emailReady) return this.error.set(AuthLabel.RegistrationUnavailable);
    const smsAccepted = this.smsAccepted();
    if (this.useSms && !smsAccepted) return this.error.set(AuthLabel.SmsConsentRequired);
    this.smsAccepted.set(false);
    this.phone = phone;
    this.loading.set(true);
    try {
      const challenge = await firstValueFrom(this.auth.sendRegistrationCode({
        ...this.verification, documentNumber: this.documentNumber, phone, privacyVersion: notice.version,
        smsAccepted, source: SmsConsentSource.Web, smsNoticeId: notice.smsNoticeId,
      }));
      this.code = '';
      this.challenge.set(challenge);
      this.countdown(challenge.resendAfterSeconds);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => this.codeInput()?.nativeElement.focus({ preventScroll: true }));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  async register() {
    const challenge = this.challenge();
    const notice = this.notice();
    if (this.loading() || !challenge || !notice || !this.termsAccepted()) return;
    this.error.set('');
    if (!/^[0-9]{6}$/.test(this.code)) return this.error.set('Ingresá los seis dígitos del código.');
    const issue = passwordIssue(this.password);
    if (issue) return this.error.set(issue);
    if (this.password !== this.confirm) return this.error.set('Las contraseñas no coinciden.');
    this.loading.set(true);
    try {
      const token = await firstValueFrom(this.auth.registerPatient({
        ...this.verification, password: this.password,
        firstName: this.firstName.trim(),
        lastName: this.lastName.trim(),
        documentNumber: this.documentNumber,
        phone: this.phone,
        privacyVersion: notice.version, origin: PrivacyOrigin.Web,
        termsVersion: notice.termsVersion, termsAccepted: this.termsAccepted(),
        whatsAppAccepted: notice.whatsAppReady && this.whatsApp(),
        challengeId: challenge.challengeId,
        code: this.code,
      }));
      clinicaSession.set(token.token, token.role, token.name);
      await this.router.navigateByUrl(AppRoute.MisTurnos);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}
