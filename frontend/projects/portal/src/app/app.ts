import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { UiToasts } from 'ui';
import { ClinicService } from 'sdk';
import { firstValueFrom } from 'rxjs';

@Component({
  imports: [RouterOutlet, UiToasts],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly clinic = inject(ClinicService);
  readonly enabled = signal(false);
  readonly loading = signal(true);
  readonly failed = signal(false);

  constructor() {
    void this.check();
  }

  async check() {
    this.loading.set(true);
    try {
      const profile = await firstValueFrom(this.clinic.clinicProfile());
      this.enabled.set(profile.setupRequired === false);
      this.failed.set(false);
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
