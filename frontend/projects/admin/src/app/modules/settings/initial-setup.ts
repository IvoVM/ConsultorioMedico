import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, clinicaSession } from 'sdk';
import { UiAuthFrame } from 'ui';
import { clinicName } from '../../clinic-name';
import { ControllerForm } from './controller-form';

@Component({
  imports: [UiAuthFrame, ControllerForm],
  template: `
    <ui-auth-frame [clinic]="clinicName()" [wide]="true">
      <header class="mb-5">
        <p class="auth-step">Configuración inicial</p>
        <h1 class="mt-2 text-3xl font-bold tracking-tight">Datos de la clínica</h1>
        <p class="mt-2 text-muted">Completá los siete campos obligatorios para habilitar la administración, el portal y la app.</p>
      </header>
      <app-controller-form [initial]="true" (saved)="enter()" />
      <button type="button" class="auth-link mt-5" (click)="logout()">Cerrar sesión</button>
      <aside class="auth-aside">
        <h2>Quién responde por los datos de tus pacientes</h2>
        <p>Indicá la persona o entidad responsable de la base de pacientes. Puede ser un profesional o la institución.</p>
        <p>Después podés actualizar estos datos en <strong>Configuración → General</strong>.</p>
      </aside>
    </ui-auth-frame>
  `,
})
export class InitialSetupPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly clinicName = clinicName;

  enter() {
    void this.router.navigateByUrl('/inicio', { replaceUrl: true });
  }

  logout() {
    void firstValueFrom(this.auth.logout()).finally(() => {
      clinicaSession.clear();
      location.href = '/ingreso';
    });
  }
}
