import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/http.interceptors';
import { Order, OrderStatus, Paged } from '../core/models';
import { UiService } from '../core/ui.service';
import { Icon } from '../shared/icon';
import { Badge, Empty, Pager } from '../shared/ui';

@Component({
  selector: 'app-orders',
  imports: [ReactiveFormsModule, Icon, Badge, Pager, Empty, CurrencyPipe, DatePipe],
  template: `
    <h1 class="page-title">Orders</h1>
    <p class="muted mt-1">Every subscription invoice, newest first.</p>

    <div class="mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter by status">
      @for (s of filters; track s.value) {
        <button role="tab" class="btn shrink-0 rounded-full border"
          [attr.aria-selected]="status() === s.value"
          [class]="status() === s.value ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200'"
          (click)="setStatus(s.value)">{{ s.label }}</button>
      }
    </div>

    <div class="card mt-4 overflow-hidden">
      <div class="p-4">
        <label class="relative block">
          <span class="sr-only">Search orders</span>
          <span class="muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"><app-icon name="search" [size]="18" /></span>
          <input class="input !pl-10" type="search" placeholder="Search invoice number or customer" [formControl]="search">
        </label>
      </div>

      @if (error()) {
        <div class="p-6 text-center text-sm" role="alert"><p class="text-rose-600">{{ error() }}</p><button class="btn-ghost mt-3" (click)="load()">Retry</button></div>
      } @else if (loading() && !result()) {
        <div class="space-y-3 p-4">@for (i of [1,2,3,4,5]; track i) { <div class="skeleton h-12"></div> }</div>
      } @else if (result()?.items?.length === 0) {
        <app-empty title="No orders match" hint="Change the filter or search term." />
      } @else {
        <div class="overflow-x-auto" [class.opacity-60]="loading()">
          <table class="w-full min-w-[640px]">
            <thead class="bg-slate-50 dark:bg-white/5"><tr><th class="th">Invoice</th><th class="th">Customer</th><th class="th">Plan</th><th class="th">Amount</th><th class="th">Date</th><th class="th">Status</th></tr></thead>
            <tbody class="divide-y divide-slate-100 dark:divide-white/5">
              @for (o of result()?.items; track o.id) {
                <tr>
                  <td class="td font-semibold">{{ o.number }}</td>
                  <td class="td">{{ o.customerName }}</td>
                  <td class="td">{{ o.plan }}</td>
                  <td class="td font-medium">{{ o.amount | currency:'USD':'symbol':'1.0-0' }}</td>
                  <td class="td muted">{{ o.createdAt | date:'MMM d, y' }}</td>
                  <td class="td">
                    @if (auth.canWrite()) {
                      <label><span class="sr-only">Status of {{ o.number }}</span>
                        <select class="input !h-9 !w-32 !text-sm" [value]="o.status" (change)="changeStatus(o, $any($event.target).value)">
                          @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
                        </select>
                      </label>
                    } @else { <app-badge [value]="o.status" /> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [pageSize]="pageSize" [total]="result()?.total ?? 0" (pageChange)="page.set($event); load()" />
      }
    </div>
  `,
})
export class OrdersPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected auth = inject(AuthService);
  protected statuses: OrderStatus[] = ['Paid', 'Pending', 'Failed', 'Refunded'];
  protected filters = [{ label: 'All', value: '' }, ...this.statuses.map(s => ({ label: s, value: s }))];
  protected pageSize = 12;
  protected page = signal(1);
  protected status = signal('');
  protected result = signal<Paged<Order> | null>(null);
  protected loading = signal(false);
  protected error = signal('');
  protected search = new FormControl('', { nonNullable: true });

  constructor() {
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => { this.page.set(1); this.load(); });
    this.load();
  }

  setStatus(s: string) {
    this.status.set(s);
    this.page.set(1);
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.api.orders({ search: this.search.value, status: this.status(), page: this.page(), pageSize: this.pageSize }).subscribe({
      next: r => { this.result.set(r); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); },
    });
  }

  changeStatus(o: Order, status: OrderStatus) {
    const previous = o.status;
    this.api.setOrderStatus(o.id, status).subscribe({
      next: () => this.ui.toast(`${o.number} marked as ${status}`),
      error: e => {
        this.ui.toast(errorMessage(e), 'error');
        o.status = previous;
        this.result.update(r => (r ? { ...r } : r));
      },
    });
  }
}
