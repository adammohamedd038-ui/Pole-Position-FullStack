import { ChangeDetectionStrategy, Component } from '@angular/core';
import { live } from '../live/live';

// Small message at the bottom of the screen when something new is published
@Component({
  selector: 'app-toast',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (live.latest(); as notice) {
      <div class="toast" role="status" aria-live="polite">
        <span aria-hidden="true">🔔</span>
        <p>{{ notice.message }}</p>
        <button type="button" (click)="live.dismiss()" aria-label="Close notification">×</button>
      </div>
    }
  `,
  styles: `
    .toast { position: fixed; right: 16px; bottom: 16px; z-index: 50; max-width: min(380px, calc(100vw - 32px));
      display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: #1b1b21; color: #f5f5f5;
      border: 1px solid #b80500; border-radius: 8px; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5); }
    p { margin: 0; overflow-wrap: anywhere; }
    button { min-width: 44px; min-height: 44px; background: transparent; color: #f5f5f5; font-size: 22px; }
  `,
})
export class Toast {
  live = live;
}
