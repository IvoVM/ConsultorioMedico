import { Component, DOCUMENT, HostListener, inject, signal } from '@angular/core';

enum Theme {
  Dark = 'dark',
  Soft = 'soft',
}

const preference = 'clinica.theme';

@Component({
  selector: 'ui-theme-toggle',
  template: `
    <button type="button" [attr.title]="label()" [attr.aria-label]="label()" (click)="toggle()">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        @if (dark()) {
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
        } @else {
          <path d="M20.5 14.2A9 9 0 0 1 9.8 3.5a9 9 0 1 0 10.7 10.7Z" />
        }
      </svg>
    </button>
  `,
  styles: `
    :host { display: flex; flex: none; }
    button {
      display: grid;
      place-items: center;
      width: 2.625rem;
      height: 2.625rem;
      color: var(--color-muted);
      border: 1px solid var(--color-rule);
      border-radius: 50%;
      cursor: pointer;
    }
    button:hover { color: var(--color-clinic); border-color: currentColor; background: var(--color-clinic-wash); }
    @media print { :host { display: none; } }
  `,
})
export class UiThemeToggle {
  private readonly root = inject(DOCUMENT).documentElement;
  readonly dark = signal(false);

  constructor() {
    let theme = this.root.dataset['theme'];
    try {
      theme = localStorage.getItem(preference) ?? theme;
    } catch {
      // Storage may be disabled. Keep the current selection while navigating.
    }
    this.apply(theme);
  }

  label() {
    return this.dark() ? 'Usar tema claro suave' : 'Usar tema oscuro';
  }

  toggle() {
    const theme = this.dark() ? Theme.Soft : Theme.Dark;
    this.apply(theme);
    try {
      localStorage.setItem(preference, theme);
    } catch {
      // The theme is still applied for this page.
    }
  }

  @HostListener('window:storage', ['$event'])
  onStorage(event: StorageEvent) {
    if (event.key === preference || event.key === null) this.apply(event.newValue);
  }

  private apply(theme?: string | null) {
    this.dark.set(theme === Theme.Dark);
    this.root.dataset['theme'] = this.dark() ? Theme.Dark : Theme.Soft;
  }
}
