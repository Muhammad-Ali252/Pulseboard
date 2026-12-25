import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { UiService } from '../core/ui.service';
import { environment } from '../../environments/environment';
import { Icon } from '../shared/icon';

interface NavItem { path: string; label: string; icon: string; adminOnly?: boolean }

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <div class="min-h-dvh lg:pl-64">
      <!-- Sidebar -->
      @if (open()) { <div class="fixed inset-0 z-30 bg-slate-950/50 lg:hidden" (click)="open.set(false)"></div> }
      <aside class="fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-ink-900 text-slate-300 transition-transform lg:w-64 lg:translate-x-0"
        [class.-translate-x-full]="!open()">
        <div class="flex h-16 items-center justify-between px-5">
          <a routerLink="/dashboard" class="flex items-center gap-2.5 text-lg font-bold text-white">
            <img src="favicon.svg" alt="" width="30" height="30"> Pulseboard
          </a>
          <button class="rounded-lg p-2 hover:bg-white/10 lg:hidden" (click)="open.set(false)" aria-label="Close menu"><app-icon name="close" /></button>
        </div>
        <nav class="flex-1 space-y-1 px-3 py-4" aria-label="Main">
          @for (item of nav(); track item.path) {
            <a [routerLink]="item.path" routerLinkActive="!bg-brand-600 !text-white"
              class="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-white/5 hover:text-white">
              <app-icon [name]="item.icon" /> {{ item.label }}
            </a>
          }
        </nav>
        @if (demo) {
          <div class="m-3 rounded-xl bg-white/5 p-4 text-xs leading-relaxed">
            <p class="font-semibold text-white">Demo mode</p>
            <p class="mt-1 text-slate-400">Sample data, saved in your browser. Try signing in as a Manager or Viewer to see roles in action.</p>
          </div>
        }
      </aside>

      <!-- Top bar -->
      <header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur dark:border-white/10 dark:bg-ink-900/85 sm:px-6">
        <button class="btn-ghost h-10 w-10 !px-0 lg:hidden" (click)="open.set(true)" aria-label="Open menu"><app-icon name="menu" /></button>
        <div class="flex-1"></div>
        <button class="btn-ghost h-10 w-10 !px-0" (click)="ui.dark.set(!ui.dark())" [attr.aria-label]="ui.dark() ? 'Switch to light mode' : 'Switch to dark mode'">
          <app-icon [name]="ui.dark() ? 'sun' : 'moon'" [size]="18" />
        </button>
        <div class="flex items-center gap-3 border-l border-slate-200 pl-3 dark:border-white/10">
          <span class="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-100">{{ initials() }}</span>
          <div class="hidden leading-tight sm:block">
            <p class="text-sm font-semibold">{{ auth.user()?.name }}</p>
            <p class="muted text-xs">{{ auth.user()?.role }}</p>
          </div>
          <button class="btn-ghost h-10 w-10 !px-0" (click)="auth.logout()" aria-label="Sign out" title="Sign out"><app-icon name="logout" [size]="18" /></button>
        </div>
      </header>

      <main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <router-outlet />
      </main>
    </div>
  `,
})
export class Shell {
  protected auth = inject(AuthService);
  protected ui = inject(UiService);
  protected open = signal(false);
  protected demo = environment.useMock;

  private items: NavItem[] = [
    { path: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
    { path: '/customers', label: 'Customers', icon: 'customers' },
    { path: '/orders', label: 'Orders', icon: 'orders' },
    { path: '/reports', label: 'Reports', icon: 'reports' },
    { path: '/users', label: 'Team', icon: 'team', adminOnly: true },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];
  protected nav = computed(() => this.items.filter(i => !i.adminOnly || this.auth.isAdmin()));
  protected initials = computed(() => (this.auth.user()?.name ?? '?').split(' ').map(p => p[0]).slice(0, 2).join(''));

  constructor() {
    inject(Router).events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.open.set(false));
  }
}
