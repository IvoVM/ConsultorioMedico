import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatPhone } from './account';
import { UiField } from './ui-field.component';

@Component({
  selector: 'ui-phone-field',
  imports: [FormsModule, UiField],
  host: { class: 'block min-w-0' },
  template: `
    <ui-field [label]="registration() ? 'Celular (obligatorio)' : required() ? 'Teléfono (obligatorio)' : 'Teléfono (opcional)'">
      <input [required]="required()" type="tel" inputmode="tel" maxlength="30" placeholder="+54 11 00000000"
        [attr.name]="kind() === 'emergency' ? 'emergencyPhone' : 'phone'"
        [attr.autocomplete]="kind() === 'patient' || kind() === 'staff' ? 'tel' : 'off'"
        [ngModel]="phone()" (ngModelChange)="phone.set($event)" (blur)="normalize()" />
      <span class="mt-1.5 block text-sm text-ink/70">
        @if (registration()) {
          Necesitás un SMS para crear tu cuenta. Administración usa este número para confirmar turnos y avisarte de cambios o cancelaciones.
        } @else if (required()) {
          Administración necesita este número para confirmar turnos y avisar si se reprograman o cancelan. Sin publicidad.
        } @else if (kind() === 'emergency') {
          Solo para emergencias y con permiso de esa persona.
        } @else {
          Para que el consultorio pueda comunicarse con vos por temas de trabajo.
        }
      </span>
    </ui-field>
  `,
})
export class UiPhoneField {
  readonly registration = input(false);
  readonly phone = model.required<string>();
  readonly kind = input<'patient' | 'reception' | 'staff' | 'emergency'>('patient');
  readonly required = computed(() => this.kind() === 'patient' || this.kind() === 'reception');

  normalize() {
    const formatted = formatPhone(this.phone());
    if (formatted !== null) this.phone.set(formatted);
  }
}
