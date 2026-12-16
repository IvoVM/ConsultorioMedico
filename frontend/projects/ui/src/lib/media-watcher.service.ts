import { Injectable, signal } from '@angular/core';

/** Same cutoff as the card layout and the collapsible sidebar. */
const mobileQuery = '(max-width: 1023px)';

@Injectable({ providedIn: 'root' })
export class MediaWatcherService {
  private readonly media = typeof matchMedia === 'function' ? matchMedia(mobileQuery) : null;
  private readonly motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  readonly reducedMotion = signal(this.motion?.matches ?? false);
  readonly mobile = signal(this.media?.matches ?? false);

  constructor() {
    this.motion?.addEventListener('change', (event) => this.reducedMotion.set(event.matches));
    this.media?.addEventListener('change', (event) => this.mobile.set(event.matches));
  }
}
