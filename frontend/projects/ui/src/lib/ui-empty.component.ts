import { Component, inject, input } from '@angular/core';
import { MediaWatcherService } from './media-watcher.service';

@Component({
  selector: 'ui-empty',
  templateUrl: './ui-empty.component.html',
  styleUrl: './ui-empty.component.css',
})
export class UiEmpty {
  readonly reducedMotion = inject(MediaWatcherService).reducedMotion;
  readonly detail = input('');
  readonly message = input('No hay datos para mostrar.');
}
