import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { UiService } from './core/ui.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <router-outlet />
    <div class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:right-4 sm:left-auto" aria-live="polite">
      @for (t of ui.toasts(); track t.id) {
        <button type="button" (click)="ui.dismiss(t.id)"
          class="pointer-events-auto flex max-w-sm items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium text-white shadow-lg"
          [class.bg-emerald-600]="t.kind === 'success'" [class.bg-rose-600]="t.kind === 'error'">
          <span aria-hidden="true">{{ t.kind === 'success' ? '✓' : '!' }}</span>{{ t.text }}
        </button>
      }
    </div>
  `,
})
export class App {
  protected ui = inject(UiService);
}
