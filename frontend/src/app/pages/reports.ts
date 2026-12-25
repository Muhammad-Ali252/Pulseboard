import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ApiService } from '../core/api.service';
import { errorMessage } from '../core/http.interceptors';
import { MonthlyReportRow } from '../core/models';
import { UiService } from '../core/ui.service';
import { ChartView } from '../shared/chart';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-reports',
  imports: [ChartView, Icon, CurrencyPipe, DecimalPipe],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Reports</h1>
        <p class="muted mt-1">Monthly performance for the last 12 months.</p>
      </div>
      <button class="btn-ghost" (click)="exportCsv()" [disabled]="!rows().length"><app-icon name="download" [size]="16" /> Export CSV</button>
    </div>

    @if (error()) {
      <div class="card mt-6 p-6 text-center" role="alert"><p class="text-rose-600">{{ error() }}</p><button class="btn-ghost mt-3" (click)="load()">Retry</button></div>
    } @else {
      <section class="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        @for (t of totals(); track t.label) {
          <div class="card p-4 sm:p-5"><p class="muted text-sm">{{ t.label }}</p><p class="mt-2 text-2xl font-bold">{{ t.text }}</p></div>
        }
      </section>

      <article class="card mt-4 p-5">
        <h2 class="font-semibold">Revenue and orders by month</h2>
        <div class="mt-4 h-80">
          @if (chart(); as cfg) { <app-chart class="h-full" [config]="cfg" label="Revenue bars and orders line by month" /> } @else { <div class="skeleton h-full"></div> }
        </div>
      </article>

      <article class="card mt-4 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full min-w-[560px]">
            <thead class="bg-slate-50 dark:bg-white/5"><tr><th class="th">Month</th><th class="th text-right">Revenue</th><th class="th text-right">Orders</th><th class="th text-right">New customers</th><th class="th text-right">Refunds</th></tr></thead>
            <tbody class="divide-y divide-slate-100 dark:divide-white/5">
              @for (r of rows(); track r.month) {
                <tr>
                  <td class="td font-medium">{{ r.month }}</td>
                  <td class="td text-right">{{ r.revenue | currency:'USD':'symbol':'1.0-0' }}</td>
                  <td class="td text-right">{{ r.orders | number }}</td>
                  <td class="td text-right">{{ r.newCustomers | number }}</td>
                  <td class="td text-right">{{ r.refunds | currency:'USD':'symbol':'1.0-0' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </article>
    }
  `,
})
export class ReportsPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected rows = signal<MonthlyReportRow[]>([]);
  protected error = signal('');

  protected totals = computed(() => {
    const r = this.rows();
    const sum = (k: keyof MonthlyReportRow) => r.reduce((s, x) => s + (x[k] as number), 0);
    const money = (n: number) => '$' + Math.round(n).toLocaleString();
    const orders = sum('orders');
    return [
      { label: '12-month revenue', text: r.length ? money(sum('revenue')) : '…' },
      { label: 'Orders', text: r.length ? orders.toLocaleString() : '…' },
      { label: 'Avg. order value', text: r.length && orders ? money(sum('revenue') / orders) : '…' },
      { label: 'New customers', text: r.length ? sum('newCustomers').toLocaleString() : '…' },
    ];
  });

  protected chart = computed<ChartConfiguration | null>(() => {
    const r = this.rows();
    if (!r.length) return null;
    return {
      type: 'bar',
      data: {
        labels: r.map(x => x.month),
        datasets: [
          { type: 'bar', label: 'Revenue ($)', data: r.map(x => x.revenue), backgroundColor: '#1f7aff', borderRadius: 6, yAxisID: 'y' },
          { type: 'line', label: 'Orders', data: r.map(x => x.orders), borderColor: '#14b8a6', backgroundColor: '#14b8a6', tension: 0.35, yAxisID: 'y1', pointRadius: 3 },
        ],
      } as ChartConfiguration['data'],
      options: {
        interaction: { intersect: false, mode: 'index' },
        plugins: { legend: { position: 'bottom', labels: { usePointStyle: true } } },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { callback: v => '$' + Number(v).toLocaleString() } },
          y1: { beginAtZero: true, position: 'right', grid: { display: false } },
        },
      },
    };
  });

  constructor() {
    this.load();
  }

  load() {
    this.error.set('');
    this.api.monthlyReport().subscribe({ next: r => this.rows.set(r), error: e => this.error.set(errorMessage(e)) });
  }

  exportCsv() {
    const head = 'Month,Revenue,Orders,New customers,Refunds';
    const body = this.rows().map(r => [r.month, r.revenue, r.orders, r.newCustomers, r.refunds].join(','));
    const blob = new Blob([[head, ...body].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pulseboard-monthly-report.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    this.ui.toast('Report downloaded');
  }
}
