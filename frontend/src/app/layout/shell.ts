import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { UiService } from '../core/ui.service';
import { environment } from '../../environments/environment';
import { Icon } from '../shared/icon';
import { AskAi } from './ask-ai';

interface NavItem { path: string; label: string; icon: string; adminOnly?: boolean }

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, AskAi],
  template: `
    <div class="min-h-dvh lg:pl-[260px]">
      <!-- Sidebar -->
      @if (open()) { <div class="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden" (click)="open.set(false)"></div> }
      <aside class="fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col border-r border-white/[.06] bg-ink-950/95 text-slate-400 backdrop-blur-xl transition-transform duration-300 lg:w-[260px] lg:translate-x-0"
        [class.-translate-x-full]="!open()">
        <div class="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(260px_160px_at_30%_0%,rgba(124,92,255,.22),transparent_70%)]"></div>
        <div class="relative flex h-16 items-center justify-between px-5">
          <a routerLink="/dashboard" class="flex items-center gap-2.5 text-[17px] font-bold tracking-tight text-white">
            <img src="favicon.svg" alt="" width="30" height="30" class="rounded-[9px] shadow-[0_0_24px_rgba(124,92,255,.55)]"> Pulseboard
          </a>
          <button class="rounded-lg p-2 hover:bg-white/10 lg:hidden" (click)="open.set(false)" aria-label="Close menu"><app-icon name="close" /></button>
        </div>
        <p class="relative mt-4 px-6 text-[11px] font-semibold tracking-[.14em] text-slate-600 uppercase">Workspace</p>
        <nav class="relative flex-1 space-y-1 px-3 py-3" aria-label="Main">
          @for (item of nav(); track item.path) {
            <a [routerLink]="item.path" routerLinkActive="!bg-white/[.06] !text-white" #rla="routerLinkActive"
              class="group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition hover:bg-white/[.04] hover:text-white">
              @if (rla.isActive) { <span class="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full bg-brand-400 shadow-[0_0_12px_rgba(155,133,255,.9)]"></span> }
              <span class="grid h-8 w-8 place-items-center rounded-lg transition" [class]="rla.isActive ? 'bg-brand-500/20 text-brand-300' : 'text-slate-500 group-hover:text-slate-300'">
                <app-icon [name]="item.icon" [size]="18" />
              </span>
              {{ item.label }}
            </a>
          }
        </nav>
        @if (demo) {
          <div class="relative m-3 overflow-hidden rounded-2xl border border-brand-400/20 bg-gradient-to-br from-brand-500/15 to-transparent p-4 text-xs leading-relaxed">
            <p class="flex items-center gap-2 font-semibold text-white"><span class="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"></span> Live demo</p>
            <p class="mt-1.5 text-slate-400">Sample data, saved in your browser. Sign in as Manager or Viewer to see roles in action.</p>
          </div>
        }
        <div class="relative flex items-center gap-3 border-t border-white/[.06] p-4">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-sky-400 text-sm font-bold text-ink-950">{{ initials() }}</span>
          <div class="min-w-0 flex-1 leading-tight">
            <p class="truncate text-sm font-semibold text-white">{{ auth.user()?.name }}</p>
            <p class="text-xs text-slate-500">{{ auth.user()?.role }}</p>
          </div>
          <button class="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[.06] hover:text-white" (click)="auth.logout()" aria-label="Sign out" title="Sign out"><app-icon name="logout" [size]="18" /></button>
        </div>
      </aside>

      <!-- Top bar -->
      <header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-xl dark:border-white/[.06] dark:bg-ink-900/70 sm:px-6">
        <button class="btn-ghost h-10 w-10 !px-0 lg:hidden" (click)="open.set(true)" aria-label="Open menu"><app-icon name="menu" /></button>
        <div class="flex items-center gap-2 text-sm">
          <span class="muted hidden sm:inline">Workspace</span>
          <span class="muted hidden sm:inline">/</span>
          <span class="font-semibold">{{ section() }}</span>
        </div>
        <div class="flex-1"></div>
        <span class="muted hidden items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium md:inline-flex dark:border-white/10">
          <span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span> All systems normal
        </span>
        <button class="btn-primary h-10 rounded-full !px-3.5 sm:!px-4" (click)="askOpen.set(true)" aria-haspopup="dialog" [attr.aria-expanded]="askOpen()">
          <app-icon name="sparkles" [size]="16" /> Ask AI
        </button>
        <button class="btn-ghost h-10 w-10 !px-0" (click)="ui.dark.set(!ui.dark())" [attr.aria-label]="ui.dark() ? 'Switch to light mode' : 'Switch to dark mode'">
          <app-icon [name]="ui.dark() ? 'sun' : 'moon'" [size]="18" />
        </button>
        <span class="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-sky-400 text-sm font-bold text-ink-950 lg:hidden">{{ initials() }}</span>
      </header>

      <main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <router-outlet />
      </main>

      @if (askOpen()) { <app-ask-ai (closed)="askOpen.set(false)" /> }
    </div>
  `,})
export class Shell {
  protected auth = inject(AuthService);
  protected ui = inject(UiService);
  protected open = signal(false);
  protected askOpen = signal(false);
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
  private url = signal('');
  protected section = computed(() => this.items.find(i => this.url().startsWith(i.path))?.label ?? 'Pulseboard');
  protected initials = computed(() => (this.auth.user()?.name ?? '?').split(' ').map(p => p[0]).slice(0, 2).join(''));

  constructor() {
    const router = inject(Router);
    this.url.set(router.url);
    router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => { this.open.set(false); this.url.set((e as NavigationEnd).urlAfterRedirects); });
  }
}
