import { Routes } from '@angular/router';
import { TenantRole } from 'sdk';
import { authGuard, roleGuard, signedInGuard, setupPath } from './auth.guard';

export const routes: Routes = [
  { path: 'ingreso', loadComponent: () => import('./modules/auth/login').then((m) => m.LoginPage) },
  { path: setupPath, canActivate: [authGuard], loadComponent: () => import('./modules/settings/initial-setup').then((m) => m.InitialSetupPage) },
  { path: 'clave', canActivate: [signedInGuard], loadComponent: () => import('./modules/auth/change-password').then((m) => m.ChangePasswordPage) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./modules/shell/shell').then((m) => m.ShellPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      { path: 'inicio', loadComponent: () => import('./modules/shell/home').then((m) => m.HomePage) },
      {
        path: 'organizacion',
        canActivate: [roleGuard(TenantRole.TenantAdmin)],
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'servicios' },
          {
            path: 'especialidades',
            children: [
              { path: '', loadComponent: () => import('./modules/organization/specialties').then((m) => m.SpecialtiesPage) },
              { path: ':specialtyId', loadComponent: () => import('./modules/organization/specialty-detail').then((m) => m.SpecialtyDetailPage) },
            ],
          },
          { path: 'obras-sociales', loadComponent: () => import('./modules/organization/insurers').then((m) => m.InsurersPage) },
          { path: 'consultorios', loadComponent: () => import('./modules/organization/resources').then((m) => m.ResourcesPage) },
          { path: 'tipos-de-turno', redirectTo: 'especialidades' },
          { path: 'turnos', redirectTo: 'especialidades' },
          { path: 'turnos/:turnoId', redirectTo: 'especialidades' },
          {
            path: ':section',
            loadComponent: () => import('./modules/organization/organization').then((m) => m.OrganizationPage),
          },
        ],
      },
      { path: 'empleados', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/employees/employees').then((m) => m.EmployeesPage) },
      { path: 'pacientes', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/patients/patients').then((m) => m.PatientsPage) },
      {
        path: 'pacientes/:patientId',
        canActivate: [roleGuard(TenantRole.TenantAdmin)],
        loadComponent: () => import('./modules/patients/patient-file').then((m) => m.PatientFilePage),
      },
      { path: 'agendas', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/schedules/schedules').then((m) => m.SchedulesPage) },
      {
        path: 'turnos',
        canActivate: [roleGuard(TenantRole.TenantAdmin, TenantRole.Secretary)],
        loadComponent: () => import('./modules/appointments/turnos').then((m) => m.TurnosPage),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'historial' },
          { path: 'historial', loadComponent: () => import('./modules/appointments/history').then((m) => m.AppointmentHistoryPage) },
          { path: 'solicitudes', loadComponent: () => import('./modules/appointments/requests').then((m) => m.AppointmentRequestsPage) },
        ],
      },
      // Clinical data left the admin: the old record screens open the patient's administrative file.
      { path: 'historias', redirectTo: 'pacientes' },
      { path: 'historias/:patientId', redirectTo: 'pacientes/:patientId' },
      { path: 'diagnosticos', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/diagnoses/diagnoses').then((m) => m.DiagnosesPage) },
      { path: 'aranceles', redirectTo: 'organizacion/especialidades' },
      { path: 'insumos', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/supplies/supplies').then((m) => m.SuppliesPage) },
      { path: 'comprobantes', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/invoices/invoices').then((m) => m.InvoicesPage) },
      { path: 'cajas', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/cash/cash-registers').then((m) => m.CashRegistersPage) },
      { path: 'conciliacion', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/cards/reconciliation').then((m) => m.ReconciliationPage) },
      { path: 'privacidad', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/privacy/desk').then((m) => m.PrivacyDeskPage) },
      { path: 'auditoria', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/audit/audit-log').then((m) => m.AuditLogPage) },
      { path: 'configuracion', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/settings/settings').then((m) => m.SettingsPage) },
      { path: 'configuracion/usuarios', canActivate: [roleGuard(TenantRole.TenantAdmin)], loadComponent: () => import('./modules/users/users').then((m) => m.UsersPage) },
    ],
  },
];
