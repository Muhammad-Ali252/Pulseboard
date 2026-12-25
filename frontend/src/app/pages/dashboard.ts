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

interface KpiCard { label: string; kpi: Kpi; format: 'money' | 'number' | 'percent'; lowerIsBetter?: boolean }

@Component({
  selector: 'app-dashboard',
  imports: [ChartView, Icon, Badge, RouterLink, CurrencyPipe, DecimalPipe, DatePipe],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Good {{ greeting }}, {{ firstName() }}</h1>
        <p class="muted mt-1">Here's how the business did over the last 30 days.</p>
      </div>
      <button class="btn-ghost" (click)="load()" [disabled]="loading()"><app-icon name="refresh" [size]="16" /> Refresh</button>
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
        @for (c of cards(); track c.label) {
          <article class="card p-4 sm:p-5">
            <p class="muted text-sm">{{ c.label }}</p>
            <p class="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              @switch (c.format) {
                @case ('money') { {{ c.kpi.value | currency:'USD':'symbol':'1.0-0' }} }
                @case ('percent') { {{ c.kpi.value | number:'1.1-1' }}% }
                @default { {{ c.kpi.value | number }} }
              }
            </p>
            <p class="mt-2 inline-flex items-center gap-1 text-xs font-semibold" [class]="good(c) ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'">
              <app-icon [name]="c.kpi.change >= 0 ? 'up' : 'down'" [size]="14" />
              {{ c.kpi.change > 0 ? '+' : '' }}{{ c.kpi.change }}{{ c.format === 'percent' ? ' pts' : '%' }}
              <span class="muted hidden font-normal sm:inline">vs last 30 days</span>
            </p>
          </article>
        } @empty {
          @for (i of [1,2,3,4]; track i) { <div class="card h-32 p-5"><div class="skeleton h-4 w-24"></div><div class="skeleton mt-4 h-8 w-32"></div></div> }
        }
      </section>

      <!-- Charts -->
      <section class="mt-4 grid gap-4 lg:grid-cols-3">
        <article class="card p-5 lg:col-span-2">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="font-semibold">Revenue, last 12 months</h2>
            @if (data(); as d) { <p class="muted text-sm">Total {{ yearTotal() | currency:'USD':'symbol':'1.0-0' }}</p> }
          </div>
          <div class="mt-4 h-72">
            @if (revenueChart(); as cfg) { <app-chart class="h-full" [config]="cfg" label="Monthly revenue line chart" /> } @else { <div class="skeleton h-full"></div> }
          </div>
        </article>
        <article class="card p-5">
          <h2 class="font-semibold">Active customers by plan</h2>
          <div class="mt-4 h-72">
            @if (planChart(); as cfg) { <app-chart class="h-full" [config]="cfg" label="Customers by plan doughnut chart" /> } @else { <div class="skeleton h-full"></div> }
          </div>
        </article>
      </section>

      <!-- Tables -->
      <section class="mt-4 grid gap-4 lg:grid-cols-3">
        <article class="card overflow-hidden lg:col-span-2">
          <div class="flex items-center justify-between p-5 pb-3">
            <h2 class="font-semibold">Recent orders</h2>
            <a routerLink="/orders" class="text-sm font-semibold text-brand-600 hover:underline dark:text-brand-400">View all</a>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[520px]">
              <thead class="bg-slate-50 dark:bg-white/5"><tr><th class="th">Invoice</th><th class="th">Customer</th><th class="th">Amount</th><th class="th">Status</th></tr></thead>
              <tbody class="divide-y divide-slate-100 dark:divide-white/5">
                @for (o of data()?.recentOrders ?? []; track o.id) {
                  <tr>
                    <td class="td font-medium">{{ o.number }}<p class="muted text-xs font-normal">{{ o.createdAt | date:'MMM d' }}</p></td>
                    <td class="td">{{ o.customerName }}<p class="muted text-xs">{{ o.plan }}</p></td>
                    <td class="td font-medium">{{ o.amount | currency:'USD':'symbol':'1.0-0' }}</td>
                    <td class="td"><app-badge [value]="o.status" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </article>
        <article class="card p-5">
          <h2 class="font-semibold">Team activity</h2>
          <ol class="mt-4 space-y-4">
            @for (a of data()?.recentActivity ?? []; track a.id) {
              <li class="flex gap-3 text-sm">
                <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500"></span>
                <div><p><span class="font-semibold">{{ a.userName }}</span> {{ a.action }} <span class="font-medium">{{ a.target }}</span></p>
                <p class="muted text-xs">{{ a.createdAt | date:'MMM d, h:mm a' }}</p></div>
              </li>
            }
          </ol>
        </article>
      </section>
    }
  `,
})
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
      { label: 'Revenue', kpi: d.revenue, format: 'money' },
      { label: 'Active subscriptions', kpi: d.activeSubscriptions, format: 'number' },
      { label: 'New customers', kpi: d.newCustomers, format: 'number' },
      { label: 'Churn rate', kpi: d.churnRate, format: 'percent', lowerIsBetter: true },
    ];
  });

  protected yearTotal = computed(() => (this.data()?.revenueByMonth ?? []).reduce((s, m) => s + m.revenue, 0));

  protected revenueChart = computed<ChartConfiguration | null>(() => {
    const d = this.data();
    if (!d) return null;
    return {
      type: 'line',
      data: {
        labels: d.revenueByMonth.map(m => m.month),
        datasets: [{
          label: 'Revenue', data: d.revenueByMonth.map(m => m.revenue), borderColor: '#1f7aff', borderWidth: 3, tension: 0.35,
          fill: true, backgroundColor: 'rgba(31,122,255,.12)', pointRadius: 0, pointHoverRadius: 5,
        }],
      },
      options: {
        interaction: { intersect: false, mode: 'index' },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` $${Number(c.parsed.y).toLocaleString()}` } } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: v => '$' + Number(v).toLocaleString() } } },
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
        datasets: [{ data: d.planBreakdown.map(p => p.count), backgroundColor: ['#93c5fd', '#1f7aff', '#0a4bb0', '#14b8a6'], borderWidth: 0 }],
      },
      options: { cutout: '68%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, padding: 16 } } } },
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

  good(c: KpiCard) {
    return c.lowerIsBetter ? c.kpi.change <= 0 : c.kpi.change >= 0;
  }
}
