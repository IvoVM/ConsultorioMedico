import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ClinicService, TenantRole, clinicaSession } from 'sdk';
import { firstValueFrom } from 'rxjs';
import { clinicName } from './clinic-name';

export const setupPath = 'configuracion-inicial';

export const signedInGuard: CanActivateFn = () =>
  clinicaSession.token() ? true : inject(Router).createUrlTree(['/ingreso']);

export const authGuard: CanActivateFn = async route => {
  const router = inject(Router);
  if (!clinicaSession.token()) return router.createUrlTree(['/ingreso']);
  if (clinicaSession.mustChangePassword()) return router.createUrlTree(['/clave']);
  const isSetup = route.routeConfig?.path === setupPath;
  const admin = clinicaSession.role() === TenantRole.TenantAdmin;
  try {
    const profile = await firstValueFrom(inject(ClinicService).clinicProfile());
    clinicName.set(profile.name);
    if (profile.setupRequired === false) return isSetup ? router.createUrlTree(['/inicio']) : true;
  } catch {
    // Keep the shell closed until the API confirms the clinic is available.
  }
  if (!admin) return router.createUrlTree(['/ingreso']);
  return isSetup ? true : router.createUrlTree(['/', setupPath]);
};

export function roleGuard(...roles: TenantRole[]): CanActivateFn {
  return () => {
    const router = inject(Router);
    if (clinicaSession.mustChangePassword()) return router.createUrlTree(['/clave']);
    const role = clinicaSession.role();
    return role && roles.includes(role) ? true : router.createUrlTree(['/ingreso']);
  };
}
