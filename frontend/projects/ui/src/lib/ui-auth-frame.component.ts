import { Component, input } from '@angular/core';
import { UiThemeToggle } from './ui-theme-toggle.component';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'ui-auth-frame',
  imports: [RouterLink, UiThemeToggle],
  template: `
    <main class="auth-page">
      <div class="auth-panel" [class.auth-wide]="wide()">
        <section class="auth-main">
          <div class="auth-heading">
            <a class="auth-brand" [routerLink]="home()">
              <img src="logo.svg" alt="" width="36" height="36" />{{ clinic() }}
            </a>
            <ui-theme-toggle />
          </div>
          <ng-content />
        </section>
        <ng-content select="aside" />
      </div>
    </main>
  `,
})
export class UiAuthFrame {
  readonly clinic = input.required<string>();
  readonly home = input<string | null>(null);
  readonly wide = input(false);
}
