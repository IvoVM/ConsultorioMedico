import { Component, input, model } from '@angular/core';
import { ConsentNotice } from './ui-consent.component';
import { UiModal } from './ui-modal.component';

export const privacyLabels = {
  kinds: { Access: 'Acceso a datos', Correction: 'Rectificación', Update: 'Actualización', Erasure: 'Supresión', Withdrawal: 'Retiro de consentimiento' },
  states: { Pending: 'Pendiente', Reviewing: 'En revisión', Resolved: 'Resuelta', Rejected: 'Rechazada' },
  origins: { Web: 'Web', Mobile: 'App móvil', Reception: 'Recepción', Email: 'Correo', Administration: 'Administración' },
  actions: { NoticePresented: 'Aviso presentado', TermsAccepted: 'Términos aceptados', WhatsAppEnabled: 'WhatsApp autorizado', WhatsAppDisabled: 'WhatsApp desactivado' },
  areas: { ClinicalRecords: 'Historias clínicas', Invoices: 'Comprobantes', AccessLogs: 'Registros de acceso', Backups: 'Copias de seguridad', Termination: 'Fin del servicio', Permissions: 'Permisos de WhatsApp', RightsRequests: 'Solicitudes de privacidad' },
  hint: 'Indicá qué dato querés consultar o corregir, por ejemplo DNI o fecha de nacimiento. No incluyas documentos, contraseñas ni información médica.',
};

interface Edition extends ConsentNotice {
  terms: string;
  termsVersion: string;
  smsConsentText: string;
  whatsAppConsentText: string;
}

@Component({
  selector: 'ui-legal-text',
  imports: [UiModal],
  template: `
    @if (notice(); as doc) {
      @if (!archive()) {
        <button type="button" class="text-link text-sm" (click)="open.set(true)">Leer los términos y condiciones de uso</button>
      }
      @if (open()) {
        <ui-modal [open]="true" wide [title]="doc.clinic" (closed)="open.set(false)">
          <div class="grid gap-3 text-sm leading-relaxed">
            <h3 class="font-semibold">Términos y condiciones · {{ doc.termsVersion }}</h3>
            <p class="whitespace-pre-line">{{ doc.terms }}</p>
            @if (archive()) {
              <h3 class="font-semibold">Aviso de privacidad · {{ doc.version }}</h3>
              <p>{{ doc.phoneSummary }}</p>
              @for (section of doc.sections; track $index) {
                <h4 class="font-semibold">{{ section.title }}</h4><p>{{ section.body }}</p>
              }
              <h3 class="font-semibold">Permisos independientes</h3>
              <p>{{ doc.smsConsentText }}</p><p>{{ doc.whatsAppConsentText }}</p>
            }
          </div>
        </ui-modal>
      }
    }
  `,
})
export class UiLegalText {
  readonly notice = input<Edition | null>(null);
  readonly archive = input(false);
  readonly open = model(false);
}
