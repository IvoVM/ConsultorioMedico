import { Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthLabel } from './auth-label';
import { UiButton } from './ui-button.component';
import { UiField } from './ui-field.component';
import { UiPassword } from './ui-password.component';

@Component({
  selector: 'ui-login-form',
  imports: [FormsModule, UiButton, UiField, UiPassword],
  templateUrl: './ui-login-form.component.html',
})
export class UiLoginForm {
  readonly label = AuthLabel;
  readonly documentNumber = model.required<string>();
  readonly password = model.required<string>();
  readonly loading = input.required<boolean>();
  readonly error = input.required<string>();
  readonly admin = input(false);
  readonly signIn = output<void>();
}
