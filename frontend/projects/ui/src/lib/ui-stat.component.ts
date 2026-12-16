import { Component, computed, input } from '@angular/core';
import { UiIcon } from './ui-icon.component';
import { UiTone } from './ui-board.component';

@Component({
  selector: 'ui-stat',
  imports: [UiIcon],
  host: { class: 'ui-stat surface', '[attr.data-tone]': 'tone()' },
  template: `
    <div class="flex items-center gap-2.5 text-sm font-semibold text-ink">
      <span class="glyph"><ui-icon [name]="icon()" [size]="22" /></span>
      <span>{{ label() }}</span>
    </div>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
      <span class="value tabular-nums">{{ shown() }}{{ suffix() }}</span>
      @if (note()) {
        <span class="chip" [class.is-ok]="tone() === tones.Ok" [class.is-warn]="tone() === tones.Warn" [class.is-bad]="tone() === tones.Bad">{{ note() }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-width: 0;
      padding: clamp(0.8rem, 1.45vw, 1.375rem);
      overflow-wrap: anywhere;
      --accent: var(--color-sky);
      --tint: var(--color-sky-wash);
    }

    :host([data-tone='ok']) { --accent: var(--color-clinic); --tint: var(--color-clinic-wash); }
    :host([data-tone='warn']) { --accent: var(--color-ochre); --tint: var(--color-ochre-wash); }
    :host([data-tone='bad']) { --accent: var(--color-pulse); --tint: var(--color-pulse-wash); }

    .glyph {
      display: grid;
      flex: none;
      width: 2.5rem;
      height: 2.5rem;
      place-items: center;
      border-radius: 0.75rem;
      background: var(--tint);
      color: var(--accent);
    }

    @media (max-width: 540px) {
      :host > div:first-child { flex-direction: column; align-items: start; }
    }

    .value {
      font-size: clamp(1.65rem, 2.35vw, 2.35rem);
      font-weight: 750;
      line-height: 1;
      letter-spacing: -0.04em;
    }
  `,
})
export class UiStat {
  readonly label = input('');
  readonly icon = input('insights');
  readonly value = input<number | string>(0);
  readonly suffix = input('');
  readonly note = input('');
  readonly tone = input<UiTone>(UiTone.Muted);
  readonly tones = UiTone;
  readonly shown = computed(() => {
    const value = this.value();
    if (typeof value !== 'number' || !Number.isFinite(value)) return String(value);
    const digits = Number.isInteger(value) ? 0 : 1;
    return value.toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  });
}
