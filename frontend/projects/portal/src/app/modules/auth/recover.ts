import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService, ClinicService, RegistrationCodeDto, errorMessage } from 'sdk';
import { AuthLabel, UiAuthFrame, UiButton, UiField, UiPassword, UiPasswordRules, passwordIssue } from 'ui';
import { firstValueFrom } from 'rxjs';
import { AppRoute } from '../../app.routes.enum';
import { readClinicName } from './clinic-name';

@Component({
  imports: [FormsModule, RouterLink, UiAuthFrame, UiButton, UiField, UiPassword, UiPasswordRules],
  templateUrl: './recover.html',
})
export class RecoverPage {
  readonly label = AuthLabel;
  readonly route = AppRoute;
  private readonly auth = inject(AuthService);
  readonly clinicName = signal('Consultorio');
  readonly challenge = signal<RegistrationCodeDto | null>(null);
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly error = signal('');
  readonly remaining = signal(0);
  email = '';
  code = '';
  password = '';
  confirm = '';
  private timer?: ReturnType<typeof setInterval>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
    void readClinicName(inject(ClinicService)).then(name => this.clinicName.set(name));
  }

  async send() {
    if (this.busy() || this.remaining()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.auth.requestRecovery({ email: this.email.trim() }));
      this.challenge.set(result);
      this.code = '';
      this.remaining.set(result.resendAfterSeconds);
      this.timer = setInterval(() => {
        this.remaining.update(value => value - 1);
        if (!this.remaining()) clearInterval(this.timer);
      }, 1000);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async reset() {
    const challengeId = this.challenge()?.challengeId;
    if (!challengeId || this.busy()) return;
    const issue = passwordIssue(this.password);
    if (issue) return this.error.set(issue);
    if (this.password !== this.confirm) return this.error.set('Las contraseñas no coinciden.');
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.auth.recoverPassword({
        email: this.email.trim(), challengeId, code: this.code, password: this.password,
      }));
      this.done.set(true);
      this.code = this.password = this.confirm = '';
      clearInterval(this.timer);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
