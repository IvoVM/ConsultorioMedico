import { Component, ElementRef, HostListener, inject, input, output, signal, viewChild } from '@angular/core';
import { MediaWatcherService } from './media-watcher.service';
import { UiAvatar } from './ui-avatar.component';
import { UiThemeToggle } from './ui-theme-toggle.component';
import { UiIcon } from './ui-icon.component';

@Component({
  selector: 'ui-page',
  imports: [UiAvatar, UiIcon, UiThemeToggle],
  templateUrl: './ui-page.component.html',
})
export class UiPage {
  readonly eyebrow = input('Clínica');
  readonly brand = input('Clínica');
  readonly title = input('');
  readonly frame = input<'shell' | 'auth' | 'entry'>('entry');
  readonly userPhoto = input<string | null>(null);
  readonly userName = input('');
  readonly userRole = input('');
  readonly logout = output<void>();
  readonly menuOpen = signal(false);

  readonly mobile = inject(MediaWatcherService).mobile;
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly sidebar = viewChild<ElementRef<HTMLElement>>('sidebar');

  openMenu() {
    this.menuOpen.set(true);
    requestAnimationFrame(() => this.sidebar()?.nativeElement.querySelector('button')?.focus());
  }

  @HostListener('document:keydown.escape')
  closeMenu() {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    requestAnimationFrame(() => this.trigger()?.nativeElement.focus());
  }

  onSidebarClick(event: Event) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('a')) this.closeMenu();
  }
}
