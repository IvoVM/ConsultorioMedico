import { Routes } from '@angular/router';
import { TenantRole, clinicaSession } from 'sdk';
import { authGuard, roleGuard, signedInGuard } from './auth.guard';
import { AppRoute, routePath } from './app.routes.enum';

export const routes: Routes = [
  { path: routePath(AppRoute.Ingreso), loadComponent: () => import('./modules/auth/login').then((m) => m.LoginPage) },
  // Sign-in used to be split by audience; old bookmarks land on the single form.
  { path: 'ingreso/empleado', redirectTo: routePath(AppRoute.Ingreso) },
  { path: 'ingreso/cuenta', redirectTo: routePath(AppRoute.Ingreso) },
  { path: routePath(AppRoute.Recuperar), loadComponent: () => import('./modules/auth/recover').then((m) => m.RecoverPage) },
  { path: routePath(AppRoute.Registro), loadComponent: () => import('./modules/auth/register').then((m) => m.RegisterPage) },
  { path: routePath(AppRoute.Clave), canActivate: [signedInGuard], loadComponent: () => import('./modules/auth/change-password').then((m) => m.ChangePasswordPage) },
  { path: routePath(AppRoute.Paciente), redirectTo: routePath(AppRoute.Reservar) },
  // The portal's home is booking for visitors, the main public action, and the panel once signed in.
  { path: '', pathMatch: 'full', redirectTo: () => routePath(clinicaSession.token() ? AppRoute.Panel : AppRoute.Reservar) },
  {
    path: '',
    loadComponent: () => import('./modules/shell/shell').then((m) => m.ShellPage),
    children: [
      { path: routePath(AppRoute.Reservar), loadComponent: () => import('./modules/appointments/request-appointment').then((m) => m.RequestAppointmentPage) },
      {
        path: '',
        canActivate: [authGuard],
        children: [
          { path: routePath(AppRoute.Panel), loadComponent: () => import('./modules/shell/dashboard').then((m) => m.DashboardPage) },
          {
            path: routePath(AppRoute.MisTurnos),
            canActivate: [roleGuard(TenantRole.Patient)],
            loadComponent: () => import('./modules/appointments/my-appointments').then((m) => m.MyAppointmentsPage),
          },
          {
            path: routePath(AppRoute.TurnosCancelados),
            canActivate: [roleGuard(TenantRole.Patient)],
            loadComponent: () => import('./modules/appointments/my-appointments').then((m) => m.MyAppointmentsPage),
          },
          {
            path: routePath(AppRoute.Agenda),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin, TenantRole.Doctor)],
            loadComponent: () => import('./modules/agenda/agenda').then((m) => m.AgendaPage),
          },
          {
            path: routePath(AppRoute.Historia),
            canActivate: [roleGuard(TenantRole.Patient, TenantRole.Doctor)],
            loadComponent: () => import('./modules/clinical/clinical-history').then((m) => m.ClinicalHistoryPage),
          },
          {
            path: routePath(AppRoute.Perfil),
            loadComponent: () => import('./modules/account/profile').then((m) => m.ProfilePage),
          },
          {
            path: routePath(AppRoute.Privacidad),
            canActivate: [roleGuard(TenantRole.Patient)],
            loadComponent: () => import('./modules/account/privacy').then((m) => m.PrivacyPage),
          },
          {
            path: routePath(AppRoute.MisComprobantes),
            canActivate: [roleGuard(TenantRole.Patient)],
            loadComponent: () => import('./modules/billing/my-invoices').then((m) => m.MyInvoicesPage),
          },
          {
            path: routePath(AppRoute.Caja),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/cash/cash').then((m) => m.CashPage),
          },
          {
            path: routePath(AppRoute.Insumos),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/supplies/supplies').then((m) => m.SuppliesPage),
          },
          {
            path: routePath(AppRoute.Cuenta),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/billing/account').then((m) => m.AccountPage),
          },
          {
            path: routePath(AppRoute.DarTurno),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/appointments/desk-booking').then((m) => m.DeskBookingPage),
          },
          {
            path: routePath(AppRoute.Solicitudes),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/appointments/desk-requests').then((m) => m.DeskRequestsPage),
          },
          {
            path: routePath(AppRoute.HistorialTurnos),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin, TenantRole.Doctor)],
            loadComponent: () => import('./modules/appointments/appointment-history').then((m) => m.AppointmentHistoryPage),
          },
          {
            path: routePath(AppRoute.ReservarPaciente),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/appointments/request-appointment').then((m) => m.RequestAppointmentPage),
          },
          {
            path: routePath(AppRoute.Mostrador),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/front-desk/front-desk').then((m) => m.FrontDeskPage),
          },
          // The front desk screen used to be called Secretaría; old bookmarks land on the new one.
          { path: 'secretaria', redirectTo: routePath(AppRoute.Mostrador) },
          {
            path: routePath(AppRoute.Pacientes),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/front-desk/patient-search').then((m) => m.PatientSearchPage),
          },
          {
            path: routePath(AppRoute.ListaEspera),
            canActivate: [roleGuard(TenantRole.Secretary, TenantRole.TenantAdmin)],
            loadComponent: () => import('./modules/appointments/waitlist').then((m) => m.WaitlistPage),
          },
          { path: routePath(AppRoute.Medico), canActivate: [roleGuard(TenantRole.Doctor)], loadComponent: () => import('./modules/clinical/doctor').then((m) => m.DoctorPage) },
          { path: routePath(AppRoute.FirmaSello), canActivate: [roleGuard(TenantRole.Doctor)], loadComponent: () => import('./modules/clinical/signature').then((m) => m.SignaturePage) },
        ],
      },
    ],
  },
];
