import { Component, computed, input } from '@angular/core';
import { UiSpinner } from './ui-spinner.component';

@Component({
  selector: 'ui-button',
  imports: [UiSpinner],
  host: { class: 'inline-flex' },
  templateUrl: './ui-button.component.html',
  styles: `
    button {
      display: inline-flex;
      width: 100%;
      min-width: 0;
      min-height: 2.75rem;
      cursor: pointer;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      border-radius: var(--radius-sm);
      padding: 0.5rem 1.15rem;
      font-size: var(--text-sm);
      font-weight: 600;
      line-height: 1.4;
      transition:
        background-color 0.2s ease,
        color 0.2s ease,
        box-shadow 0.2s ease,
        transform 0.25s cubic-bezier(0.16, 0.84, 0.32, 1);
    }

    button:hover:not(:disabled) {
      transform: translateY(-1px);
    }

    button:active:not(:disabled) {
      transform: scale(0.98);
    }

    button:disabled {
      cursor: not-allowed;
      transform: none;
      background: var(--color-mist);
      color: var(--color-muted);
      box-shadow: inset 0 0 0 1px var(--color-rule);
    }

    button:disabled:hover,
    button:disabled:active {
      transform: none;
      background: var(--color-mist);
    }

    .btn-primary {
      background: var(--color-clinic);
      color: var(--color-on-accent);
      box-shadow: 0 3px 7px #00746924;
    }

    .btn-primary:hover:not(:disabled) {
      background: var(--color-clinic-deep);
      box-shadow: var(--shadow-lift);
    }

    .btn-secondary {
      background: var(--color-surface);
      color: var(--color-forest);
      box-shadow: inset 0 0 0 1px var(--control-border);
    }

    .btn-secondary:hover:not(:disabled) {
      background: var(--color-clinic-wash);
      box-shadow: inset 0 0 0 1px var(--control-border);
    }

    .btn-error {
      background: var(--color-pulse);
      color: var(--color-on-accent);
    }

    .btn-error:hover:not(:disabled) {
      background: var(--color-pulse-deep);
    }
  `,
})
export class UiButton {
  readonly type = input<'button' | 'submit'>('button');
  readonly form = input<string | null>(null);
  readonly variant = input<'primary' | 'secondary' | 'error' | 'ghost' | 'danger' | 'outlined'>('primary');
  readonly disabled = input(false);
  readonly loading = input(false);
  readonly busy = computed(() => this.disabled() || this.loading());
  readonly classes = computed(() => {
    const variant = this.variant();
    if (variant === 'ghost' || variant === 'outlined') return 'btn-secondary';
    if (variant === 'danger') return 'btn-error';
    return `btn-${variant}`;
  });
}
