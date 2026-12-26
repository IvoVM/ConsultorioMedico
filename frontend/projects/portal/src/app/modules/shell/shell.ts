import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService, ClinicService, TenantRole, clinicaSession } from 'sdk';
import { firstValueFrom } from 'rxjs';
import { AuthLabel, NavNode, UiNav, UiPage, UiThemeToggle } from 'ui';
import { readClinicName } from '../auth/clinic-name';
import { AppRoute } from '../../app.routes.enum';
import { OwnProfile } from '../account/own-profile';
import { roleLabel } from './models/role-labels';

@Component({
  imports: [RouterOutlet, RouterLink, UiPage, UiNav, UiThemeToggle],
  providers: [OwnProfile],
  templateUrl: './shell.html',
})
export class ShellPage {
  readonly label = AuthLabel;
  private readonly auth = inject(AuthService);
  private readonly clinic = inject(ClinicService);
  private readonly router = inject(Router);
  readonly profile = inject(OwnProfile);
  readonly session = clinicaSession;
  readonly route = AppRoute;
  readonly roleText = computed(() => roleLabel(this.session.role()));
  readonly clinicName = signal('Consultorio');
  readonly menu = computed((): NavNode[] => {
    const role = this.session.role();
    const nodes: NavNode[] = [];
    if (this.session.token()) nodes.push({ label: 'Inicio', path: AppRoute.Panel, exact: true, icon: 'monitor_heart' });
    if (role === TenantRole.Secretary || role === TenantRole.TenantAdmin || role === TenantRole.Doctor) nodes.push({ label: 'Agenda', path: AppRoute.Agenda, icon: 'calendar_view_week' });
    if (role === TenantRole.Patient) {
      // Booking is the patient's main action, so it stands alone; what they already booked lives under Turnos.
      nodes.push({ label: 'Reservar turno', path: AppRoute.Reservar, icon: 'event_upcoming' });
      nodes.push({
        label: 'Turnos',
        icon: 'calendar_month',
        children: [
          { label: 'Historial de turnos', path: AppRoute.MisTurnos, icon: 'event_available' },
          { label: 'Cancelados', path: AppRoute.TurnosCancelados, icon: 'event_busy' },
        ],
      });
      nodes.push({ label: 'Historia clínica', path: AppRoute.Historia, icon: 'clinical_notes' });
      nodes.push({ label: 'Mis comprobantes', path: AppRoute.MisComprobantes, icon: 'receipt_long' });
      nodes.push({ label: 'Privacidad', path: AppRoute.Privacidad, icon: 'shield_person' });
    } else if (role === TenantRole.Secretary || role === TenantRole.TenantAdmin) {
      nodes.push({
        label: 'Turnos',
        icon: 'calendar_month',
        children: [
          { label: 'Dar un turno', path: AppRoute.DarTurno, icon: 'add_circle' },
          { label: 'Solicitudes', path: AppRoute.Solicitudes, icon: 'pending_actions' },
          { label: 'Lista de espera', path: AppRoute.ListaEspera, icon: 'hourglass_top' },
          { label: 'Historial', path: AppRoute.HistorialTurnos, icon: 'history' },
        ],
      });
    } else if (this.session.token()) {
      nodes.push({ label: 'Reservar', path: AppRoute.Reservar, icon: 'event_upcoming' });
    }
    if (role === TenantRole.Doctor) {
      nodes.push({
        label: 'Consultorio',
        icon: 'medical_services',
        children: [
          { label: 'Atención', path: AppRoute.Medico, icon: 'stethoscope' },
          { label: 'Historia', path: AppRoute.Historia, icon: 'clinical_notes' },
          { label: 'Turnos', path: AppRoute.HistorialTurnos, icon: 'history' },
          { label: 'Firma y sello', path: AppRoute.FirmaSello, icon: 'signature' },
        ],
      });
    }
    if (role === TenantRole.Secretary || role === TenantRole.TenantAdmin) {
      nodes.push({ label: 'Mostrador', path: AppRoute.Mostrador, icon: 'desk' });
      nodes.push({ label: 'Pacientes', path: AppRoute.Pacientes, icon: 'person_search' });
      nodes.push({ label: 'Caja', path: AppRoute.Caja, icon: 'point_of_sale' });
      nodes.push({ label: 'Insumos', path: AppRoute.Insumos, icon: 'inventory_2' });
    }
    if (this.session.token()) nodes.push({ label: 'Mi perfil', path: AppRoute.Perfil, icon: 'person' });
    return nodes;
  });

  constructor() {
    if (this.session.token() && this.session.mustChangePassword()) void this.router.navigateByUrl(AppRoute.Clave);
    if (this.session.token() && !this.session.mustChangePassword()) void this.profile.load().catch(() => undefined);
    void readClinicName(this.clinic).then((name) => this.clinicName.set(name));
  }

  logout() {
    void firstValueFrom(this.auth.logout()).finally(() => {
      clinicaSession.clear();
      location.href = AppRoute.Ingreso;
    });
  }
}
