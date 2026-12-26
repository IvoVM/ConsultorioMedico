import { Component, computed, input } from '@angular/core';

const tones = [
  ['var(--color-clinic-wash)', 'var(--color-clinic-deep)'],
  ['var(--color-ochre-wash)', 'var(--color-ochre)'],
  ['var(--color-sky-wash)', 'var(--color-sky)'],
  ['var(--color-pulse-wash)', 'var(--color-pulse-deep)'],
  ['var(--color-mist)', 'var(--color-forest)'],
  ['var(--color-clinic-wash)', 'var(--color-leaf-deep)'],
] as const;

export function initials(name: string) {
  const parts = name
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? '');
  return (first + last).toUpperCase();
}

@Component({
  selector: 'ui-avatar',
  host: {
    class: 'ui-avatar',
    '[style.width]': 'size()',
    '[style.height]': 'size()',
    '[style.background]': 'tone()[0]',
    '[style.color]': 'tone()[1]',
    'aria-hidden': 'true',
  },
  template: `@if (photo()) { <img [src]="'data:image/jpeg;base64,' + photo()" alt="" /> } @else { {{ letters() }} }`,
  styles: `
    img { width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
    :host {
      display: inline-grid;
      flex-shrink: 0;
      place-items: center;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      box-shadow: inset 0 0 0 1px rgb(14 42 34 / 0.06);
    }
  `,
})
export class UiAvatar {
  readonly name = input('');
  readonly photo = input<string | null>(null);
  readonly size = input('2.25rem');
  readonly letters = computed(() => initials(this.name()));
  readonly tone = computed(() => {
    let hash = 0;
    for (const char of this.name()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return tones[hash % tones.length];
  });
}
