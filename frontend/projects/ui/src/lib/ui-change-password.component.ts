import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { passwordIssue } from './account';
import { UiAuthFrame } from './ui-auth-frame.component';
import { UiButton } from './ui-button.component';
import { UiField } from './ui-field.component';
import { UiPassword } from './ui-password.component';
import { UiPasswordRules } from './ui-password-rules.component';

@Component({
  selector: 'ui-change-password',
  imports: [FormsModule, UiAuthFrame, UiButton, UiField, UiPassword, UiPasswordRules],
  templateUrl: './ui-change-password.component.html',
})
export class UiChangePassword {
  readonly clinic = input.required<string>();
  readonly loading = input.required<boolean>();
  readonly error = input.required<string>();
  readonly save = output<string>();
  readonly back = output<void>();
  password = '';
  confirm = '';

  get canSave() {
    return !this.loading() && !passwordIssue(this.password) && this.password === this.confirm;
  }
}
