import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, ClinicService, PrivacyNoticeDto, clinicaSession, errorMessage } from 'sdk';
import { UiButton, UiConsent, UiField, UiPhoneField, UiPassword, formatPhone, passwordIssue } from 'ui';
import { firstValueFrom } from 'rxjs';
import { readClinicName } from './clinic-name';
import { AppRoute } from '../../app.routes.enum';
import { AuthDraft, AuthFrom } from './auth-from';

@Component({
  imports: [FormsModule, RouterLink, UiButton, UiConsent, UiField, UiPhoneField, UiPassword],
  templateUrl: './register.html',
  styles: `
    @media (min-width: 960px) {
      .auth-intro {
        justify-content: flex-start;
        padding-top: 2.5rem;
      }

      .auth-side { align-items: start; }
    }
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly clinic = inject(ClinicService);
  private readonly router = inject(Router);
  readonly clinicName = signal('Consultorio');
  documentNumber = '';
  firstName = '';
  lastName = '';
  phone = '';
  readonly paths = AppRoute;
  readonly fromRequest = signal(false);
  password = '';
  confirm = '';
  readonly error = signal('');
  readonly loading = signal(false);
  readonly notice = signal<PrivacyNoticeDto | null>(null);
  readonly accepted = signal(false);

  constructor() {
    void readClinicName(this.clinic).then((name) => this.clinicName.set(name));
    this.clinic.privacyNotice().subscribe({ next: (notice) => this.notice.set(notice) });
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

  async submit() {
    this.error.set('');
    const issue = passwordIssue(this.password);
    if (issue) {
      this.error.set(issue);
      return;
    }
    if (this.password !== this.confirm) {
      this.error.set('Las contraseñas no coinciden.');
      return;
    }
    if (!this.accepted()) {
      this.error.set('Leé el aviso de privacidad y marcá que lo aceptás para crear la cuenta.');
      return;
    }
    const phone = formatPhone(this.phone);
    if (phone === null) {
      this.error.set(this.phone.trim() ? 'El teléfono no es válido.' : 'El teléfono de contacto es obligatorio.');
      return;
    }
    this.phone = phone;
    this.loading.set(true);
    try {
      const token = await firstValueFrom(
        this.auth.registerPatient({
          password: this.password,
          firstName: this.firstName,
          lastName: this.lastName,
          documentNumber: this.documentNumber,
          phone: this.phone,
          privacyVersion: this.notice()?.version ?? null,
        }),
      );
      clinicaSession.set(token.token, token.role, token.name);
      await this.router.navigateByUrl(AppRoute.MisTurnos);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}
