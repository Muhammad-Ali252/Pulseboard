import { Component, inject, signal } from '@angular/core';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/http.interceptors';
import { UiService } from '../core/ui.service';
import { environment } from '../../environments/environment';
import { Badge } from '../shared/ui';

@Component({
  selector: 'app-settings',
  imports: [Badge],
  template: `
    <h1 class="page-title">Settings</h1>
    <p class="muted mt-1">Your account and app preferences.</p>

    <div class="mt-6 grid gap-4 lg:grid-cols-2">
      <section class="card p-5">
        <h2 class="font-semibold">Profile</h2>
        <dl class="mt-4 space-y-3 text-sm">
          <div class="flex justify-between gap-4"><dt class="muted">Name</dt><dd class="font-medium">{{ auth.user()?.name }}</dd></div>
          <div class="flex justify-between gap-4"><dt class="muted">Email</dt><dd class="font-medium break-all">{{ auth.user()?.email }}</dd></div>
          <div class="flex justify-between gap-4"><dt class="muted">Role</dt><dd><app-badge [value]="auth.user()?.role ?? ''" /></dd></div>
        </dl>
      </section>

      <section class="card p-5">
        <h2 class="font-semibold">Appearance</h2>
        <p class="muted mt-1 text-sm">Choose how Pulseboard looks on this device.</p>
        <div class="mt-4 grid grid-cols-2 gap-2">
          <button class="btn-ghost h-12" [class.!border-brand-600]="!ui.dark()" [attr.aria-pressed]="!ui.dark()" (click)="ui.dark.set(false)">Light</button>
          <button class="btn-ghost h-12" [class.!border-brand-600]="ui.dark()" [attr.aria-pressed]="ui.dark()" (click)="ui.dark.set(true)">Dark</button>
        </div>
      </section>

      @if (demo && auth.isAdmin()) {
        <section class="card p-5 lg:col-span-2">
          <h2 class="font-semibold">Demo data</h2>
          <p class="muted mt-1 text-sm">Changes you make in the demo are saved in this browser. Reset to start again with the original sample data.</p>
          <button class="btn-ghost mt-4" [disabled]="busy()" (click)="reset()">{{ busy() ? 'Resetting…' : 'Reset demo data' }}</button>
        </section>
      }
    </div>
  `,
})
export class SettingsPage {
  protected auth = inject(AuthService);
  protected ui = inject(UiService);
  private api = inject(ApiService);
  protected demo = environment.useMock;
  protected busy = signal(false);

  reset() {
    this.busy.set(true);
    this.api.resetDemo().subscribe({
      next: () => { this.busy.set(false); this.ui.toast('Demo data reset'); },
      error: e => { this.busy.set(false); this.ui.toast(errorMessage(e), 'error'); },
    });
  }
}
