import { Component } from '@angular/core';

@Component({
  selector: 'ui-clinic',
  host: { 'aria-hidden': 'true' },
  templateUrl: './ui-clinic.component.html',
  styles: `
    :host { display: block; pointer-events: none; }
    svg { display: block; width: 100%; }
    .clouds { animation: drift-in 1.2s var(--ease-out-soft); }
    .sun { animation: sunrise 0.85s var(--ease-out-soft); }
    @keyframes drift-in { from { transform: translateX(-18px); opacity: 0; } }
    @keyframes sunrise { from { transform: translateY(28px); opacity: 0; } }
  `,
})
export class UiClinic {}
