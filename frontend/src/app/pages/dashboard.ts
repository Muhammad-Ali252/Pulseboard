import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartConfiguration } from 'chart.js';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/http.interceptors';
import { DashboardSummary, Kpi } from '../core/models';
import { ChartView } from '../shared/chart';
import { Icon } from '../shared/icon';
import { Badge } from '../shared/ui';

interface KpiCard { label: string; kpi: Kpi; format: 'money' | 'number' | 'percent'; lowerIsBetter?: boolean; icon: string; color: string; chip: string; glow: string }

const tone = (color: string, rgb: string) => ({ color, chip: `rgba(${rgb},.12)`, glow: `rgba(${rgb},.18)` });

@Component({
  selector: 'app-dashboard',
  imports: [ChartView, Icon, Badge, RouterLink, CurrencyPipe, DecimalPipe, DatePipe],
  template: `
    <div class="rise flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="inline-flex items-center gap-2 rounded-full border border-brand-500/25 bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-600 dark:text-brand-300">
          <span class="h-1.5 w-1.5 rounded-full bg-brand-500 dark:bg-brand-400"></span> Last 30 days · {{ today | date:'MMM d, y' }}
        </p>
        <h1 class="page-title mt-3">Good {{ greeting }}, <span class="dark:gradient-text">{{ firstName() }}</span></h1>
        <p class="muted mt-1">Here's how the business is performing right now.</p>
      </div>
      <button class="btn-ghost" (click)="load()" [disabled]="loading()"><app-icon name="refresh" [size]="16" [class.animate-spin]="loading()" /> Refresh</button>
    </div>

    @if (error()) {
      <div class="card mt-6 p-6 text-center" role="alert">
        <p class="font-semibold">Couldn't load the dashboard</p>
        <p class="muted mt-1 text-sm">{{ error() }}</p>
        <button class="btn-primary mt-4" (click)="load()">Try again</button>
      </div>
    } @else {
      <!-- KPI cards -->
      <section class="mt-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-label="Key metrics">
        @for (c of cards(); track c.label; let i = $index) {
          <article class="glow-card rise group p-4 transition duration-300 hover:-translate-y-0.5 sm:p-5" [style.animation-delay.ms]="i * 70">
            <div class="pointer-events-none absolute -top-16 -right-10 h-36 w-36 rounded-full opacity-60 blur-3xl transition group-hover:opacity-100" [style.background]="c.glow"></div>
            <div class="pointer-events-none absolute inset-x-0 top-0 h-px" [style.background]="'linear-gradient(90deg,transparent,' + c.color + ',transparent)'"></div>
            <div class="relative flex items-start justify-between gap-2">
              <p class="muted text-[13px] font-medium">{{ c.label }}</p>
              <span class="hidden h-9 w-9 place-items-center rounded-xl sm:grid" [style.background]="c.chip" [style.color]="c.color"><app-icon [name]="c.icon" [size]="18" /></span>
            </div>
            <p class="relative mt-2 text-[22px] font-bold tracking-tight sm:mt-3 sm:text-[30px]">
              @switch (c.format) {
                @case ('money') { {{ c.kpi.value | currency:'USD':'symbol':'1.0-0' }} }
                @case ('percent') { {{ c.kpi.value | number:'1.1-1' }}% }
                @default { {{ c.kpi.value | number }} }
              }
            </p>
            <p class="relative mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span class="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold"
                [class]="good(c) ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'">
                <app-icon [name]="c.kpi.change >= 0 ? 'up' : 'down'" [size]="13" />
                {{ c.kpi.change > 0 ? '+' : '' }}{{ c.kpi.change }}{{ c.format === 'percent' ? ' pts' : '%' }}
              </span>
              <span class="muted hidden sm:inline">vs last 30 days</span>
            </p>
          </article>
        } @empty {
          @for (i of [1,2,3,4]; track i) { <div class="card h-[132px] p-5"><div class="skeleton h-4 w-24"></div><div class="skeleton mt-4 h-8 w-32"></div></div> }
        }
      </section>

      <!-- Charts -->
      <section class="mt-4 grid gap-4 lg:grid-cols-3">
        <article class="glow-card rise flex flex-col p-5 sm:p-6 lg:col-span-2" style="animation-delay:.25s">
          <div class="pointer-events-none absolute -top-24 left-1/3 h-48 w-80 rounded-full bg-brand-500/10 blur-3xl"></div>
          <div class="relative flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 class="font-semibold">Revenue</h2>
              <p class="muted text-sm">Last 12 months</p>
            </div>
            @if (data(); as d) {
              <div class="text-right">
                <p class="text-2xl font-bold tracking-tight">{{ yearTotal() | currency:'USD':'symbol':'1.0-0' }}</p>
                <p class="muted text-xs">Total for the period</p>
              </div>
            }
          </div>
          <div class="relative mt-5 h-64 sm:h-72 lg:h-auto lg:min-h-72 lg:flex-1">
            @if (revenueChart(); as cfg) { <app-chart class="h-full" [config]="cfg" label="Monthly revenue line chart" /> } @else { <div class="skeleton h-full"></div> }
          </div>
        </article>
        <article class="glow-card rise p-5 sm:p-6" style="animation-delay:.32s">
          <h2 class="font-semibold">Customers by plan</h2>
          <p class="muted text-sm">Active subscriptions</p>
          <div class="relative mt-4 h-60">
            @if (planChart(); as cfg) {
              <app-chart class="h-full" [config]="cfg" label="Customers by plan doughnut chart" />
              <div class="pointer-events-none absolute inset-0 grid place-items-center">
                <div class="text-center"><p class="text-2xl font-bold">{{ planTotal() | number }}</p><p class="muted text-xs">active</p></div>
              </div>
            } @else { <div class="skeleton h-full"></div> }
          </div>
          <ul class="mt-4 space-y-2.5">
            @for (p of data()?.planBreakdown ?? []; track p.plan; let i = $index) {
              <li class="flex items-center gap-3 text-sm">
                <span class="h-2.5 w-2.5 rounded-full" [style.background]="planColors[i % planColors.length]"></span>
                <span class="flex-1">{{ p.plan }}</span>
                <span class="font-semibold">{{ p.count | number }}</span>
                <span class="muted w-12 text-right text-xs">{{ planTotal() ? (p.count / planTotal() * 100 | number:'1.0-0') : 0 }}%</span>
              </li>
            }
          </ul>
        </article>
      </section>

      <!-- Tables -->
      <section class="mt-4 grid gap-4 lg:grid-cols-3">
        <article class="card rise overflow-hidden lg:col-span-2" style="animation-delay:.4s">
          <div class="flex items-center justify-between p-5 pb-3 sm:px-6">
            <div><h2 class="font-semibold">Recent orders</h2><p class="muted text-sm">Latest invoices across all plans</p></div>
            <a routerLink="/orders" class="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline dark:text-brand-300">View all <app-icon name="chevronRight" [size]="16" /></a>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[520px]">
              <thead class="border-y border-slate-100 dark:border-white/[.05]"><tr><th class="th sm:pl-6">Invoice</th><th class="th">Customer</th><th class="th">Amount</th><th class="th">Status</th></tr></thead>
              <tbody class="divide-y divide-slate-100 dark:divide-white/[.05]">
                @for (o of data()?.recentOrders ?? []; track o.id) {
                  <tr class="transition hover:bg-slate-50 dark:hover:bg-white/[.025]">
                    <td class="td font-medium sm:pl-6">{{ o.number }}<p class="muted text-xs font-normal">{{ o.createdAt | date:'MMM d' }}</p></td>
                    <td class="td">
                      <div class="flex items-center gap-3">
                        <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-500/10 text-xs font-bold text-brand-600 dark:text-brand-300">{{ o.customerName.charAt(0) }}</span>
                        <div>{{ o.customerName }}<p class="muted text-xs">{{ o.plan }}</p></div>
                      </div>
                    </td>
                    <td class="td font-semibold">{{ o.amount | currency:'USD':'symbol':'1.0-0' }}</td>
                    <td class="td"><app-badge [value]="o.status" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </article>
        <article class="card rise p-5 sm:p-6" style="animation-delay:.48s">
          <h2 class="font-semibold">Team activity</h2>
          <p class="muted text-sm">What your team changed recently</p>
          <ol class="relative mt-5 space-y-5 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px before:bg-slate-200 dark:before:bg-white/[.07]">
            @for (a of data()?.recentActivity ?? []; track a.id) {
              <li class="relative flex gap-3 text-sm">
                <span class="relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[11px] font-bold text-brand-600 ring-1 ring-slate-200 dark:bg-ink-800 dark:text-brand-300 dark:ring-white/10">{{ initialsOf(a.userName) }}</span>
                <div class="pt-1"><p><span class="font-semibold">{{ a.userName }}</span><span class="muted">{{ ' ' + a.action + ' ' }}</span><span class="font-medium">{{ a.target }}</span></p>
                <p class="muted mt-0.5 text-xs">{{ a.createdAt | date:'MMM d, h:mm a' }}</p></div>
              </li>
            }
          </ol>
        </article>
      </section>
    }
  `,})
export class DashboardPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  protected data = signal<DashboardSummary | null>(null);
  protected loading = signal(false);
  protected error = signal('');
  protected greeting = (() => { const h = new Date().getHours(); return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; })();
  protected firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? '');

  protected cards = computed<KpiCard[]>(() => {
    const d = this.data();
    if (!d) return [];
    return [
      { label: 'Revenue', kpi: d.revenue, format: 'money', icon: 'dollar', ...tone('#9b85ff', '124,92,255') },
      { label: 'Active subscriptions', kpi: d.activeSubscriptions, format: 'number', icon: 'activity', ...tone('#38bdf8', '56,189,248') },
      { label: 'New customers', kpi: d.newCustomers, format: 'number', icon: 'customers', ...tone('#34d399', '52,211,153') },
      { label: 'Churn rate', kpi: d.churnRate, format: 'percent', lowerIsBetter: true, icon: 'trendDown', ...tone('#fb7185', '251,113,133') },
    ];
  });

  protected today = new Date();
  protected planColors = ['#7c5cff', '#38bdf8', '#34d399', '#f5a3ff'];
  protected planTotal = computed(() => (this.data()?.planBreakdown ?? []).reduce((s, p) => s + p.count, 0));
  protected yearTotal = computed(() => (this.data()?.revenueByMonth ?? []).reduce((s, m) => s + m.revenue, 0));

  protected revenueChart = computed<ChartConfiguration | null>(() => {
    const d = this.data();
    if (!d) return null;
    return {
      type: 'line',
      data: {
        labels: d.revenueByMonth.map(m => m.month),
        datasets: [{
          label: 'Revenue', data: d.revenueByMonth.map(m => m.revenue), borderColor: '#9b85ff', borderWidth: 2.5, tension: 0.4,
          fill: true, pointRadius: 0, pointHoverRadius: 6, pointHoverBackgroundColor: '#fff', pointHoverBorderColor: '#7c5cff', pointHoverBorderWidth: 3,
          backgroundColor: (ctx: any) => {
            const { chart } = ctx; const area = chart.chartArea;
            if (!area) return 'rgba(124,92,255,.15)';
            const g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g.addColorStop(0, 'rgba(124,92,255,.35)'); g.addColorStop(1, 'rgba(124,92,255,0)');
            return g;
          },
        }],
      },
      options: {
        interaction: { intersect: false, mode: 'index' },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` $${Number(c.parsed.y).toLocaleString()}` } } },
        scales: { x: { grid: { display: false }, border: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 6 } }, y: { beginAtZero: true, border: { display: false }, grid: { color: 'rgba(148,163,184,.08)' }, ticks: { maxTicksLimit: 5, callback: v => '$' + (Number(v) >= 1000 ? Math.round(Number(v) / 1000) + 'k' : v) } } },
      },
    };
  });

  protected planChart = computed<ChartConfiguration | null>(() => {
    const d = this.data();
    if (!d) return null;
    return {
      type: 'doughnut',
      data: {
        labels: d.planBreakdown.map(p => p.plan),
        datasets: [{ data: d.planBreakdown.map(p => p.count), backgroundColor: this.planColors, borderWidth: 0, spacing: 3, borderRadius: 6, hoverOffset: 6 }],
      },
      options: { cutout: '76%', plugins: { legend: { display: false } } },
    };
  });

  constructor() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.api.dashboard().subscribe({
      next: d => { this.data.set(d); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); },
    });
  }

  initialsOf(n: string) {
    return n.split(' ').map(p => p[0]).slice(0, 2).join('');
  }

  good(c: KpiCard) {
    return c.lowerIsBetter ? c.kpi.change <= 0 : c.kpi.change >= 0;
  }
}
