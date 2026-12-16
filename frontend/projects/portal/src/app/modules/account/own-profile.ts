import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService, PatientProfileDto } from 'sdk';

// Scoped to the signed-in shell. Opening /perfil directly shares the sidebar's request.
@Injectable()
export class OwnProfile {
  private readonly auth = inject(AuthService);
  private pending?: Promise<PatientProfileDto>;
  readonly photo = signal<string | null>(null);

  load() {
    return this.pending ??= firstValueFrom(this.auth.profile())
      .then((profile) => {
        this.photo.set(profile.photo ?? null);
        return profile;
      })
      .finally(() => this.pending = undefined);
  }
}
