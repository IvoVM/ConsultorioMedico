import { Component, input } from '@angular/core';
import { passwordRules } from './account';

@Component({
  selector: 'ui-password-rules',
  template: `
    <ul class="auth-rules" aria-label="Requisitos de la contraseña">
      @for (rule of rules; track rule.label) {
        @let met = rule.test(password());
        <li [class.met]="met">
          <span class="sr-only">{{ met ? 'Cumplido' : 'Pendiente' }}</span>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" />
            @if (met) { <path d="m6 10 3 3 5-6" /> }
          </svg>
          {{ rule.label }}
        </li>
      }
    </ul>
    @if (confirm()) {
      <p role="status" [class.met]="confirm() === password()">
        {{ confirm() === password() ? 'Las contraseñas coinciden.' : 'Las contraseñas no coinciden.' }}
      </p>
    }
  `,
})
export class UiPasswordRules {
  readonly rules = passwordRules;
  readonly password = input.required<string>();
  readonly confirm = input.required<string>();
}
