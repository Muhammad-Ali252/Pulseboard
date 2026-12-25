import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/http.interceptors';
import { Customer, CustomerStatus, Paged, Plan, PLANS } from '../core/models';
import { UiService } from '../core/ui.service';
import { Icon } from '../shared/icon';
import { Badge, Empty, Modal, Pager } from '../shared/ui';

@Component({
  selector: 'app-customers',
  imports: [ReactiveFormsModule, Icon, Badge, Pager, Modal, Empty, CurrencyPipe, DatePipe],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Customers</h1>
        <p class="muted mt-1">{{ result()?.total ?? '…' }} companies on Pulseboard</p>
      </div>
      @if (auth.canWrite()) { <button class="btn-primary" (click)="openForm()"><app-icon name="plus" [size]="18" /> Add customer</button> }
    </div>

    <div class="card mt-6 overflow-hidden">
      <div class="flex flex-col gap-3 p-4 sm:flex-row">
        <label class="relative flex-1">
          <span class="sr-only">Search customers</span>
          <span class="muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"><app-icon name="search" [size]="18" /></span>
          <input class="input !pl-10" type="search" placeholder="Search company, contact or email" [formControl]="search">
        </label>
        <label class="sm:w-48"><span class="sr-only">Status</span>
          <select class="input" [formControl]="status">
            <option value="">All statuses</option>
            @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
          </select>
        </label>
      </div>

      @if (error()) {
        <div class="p-6 text-center text-sm" role="alert"><p class="text-rose-600">{{ error() }}</p><button class="btn-ghost mt-3" (click)="load()">Retry</button></div>
      } @else if (loading() && !result()) {
        <div class="space-y-3 p-4">@for (i of [1,2,3,4,5]; track i) { <div class="skeleton h-12"></div> }</div>
      } @else if (result()?.items?.length === 0) {
        <app-empty title="No customers found" hint="Try a different search or status filter." />
      } @else {
        <!-- Desktop table -->
        <div class="hidden overflow-x-auto md:block" [class.opacity-60]="loading()">
          <table class="w-full">
            <thead class="bg-slate-50 dark:bg-white/5"><tr>
              <th class="th">Company</th><th class="th">Country</th><th class="th">Plan</th><th class="th">MRR</th><th class="th">Status</th><th class="th">Since</th>
              @if (auth.canWrite()) { <th class="th text-right">Actions</th> }
            </tr></thead>
            <tbody class="divide-y divide-slate-100 dark:divide-white/5">
              @for (c of result()?.items; track c.id) {
                <tr class="hover:bg-slate-50/70 dark:hover:bg-white/[.03]">
                  <td class="td"><p class="font-semibold">{{ c.company }}</p><p class="muted text-xs">{{ c.contactName }} · {{ c.email }}</p></td>
                  <td class="td">{{ c.country }}</td>
                  <td class="td">{{ c.plan }}</td>
                  <td class="td font-medium">{{ c.mrr | currency:'USD':'symbol':'1.0-0' }}</td>
                  <td class="td"><app-badge [value]="c.status" /></td>
                  <td class="td muted">{{ c.createdAt | date:'MMM d, y' }}</td>
                  @if (auth.canWrite()) {
                    <td class="td text-right whitespace-nowrap">
                      <button class="btn-ghost h-9 w-9 !px-0" (click)="openForm(c)" [attr.aria-label]="'Edit ' + c.company"><app-icon name="edit" [size]="16" /></button>
                      @if (auth.isAdmin()) { <button class="btn-ghost ml-1 h-9 w-9 !px-0 text-rose-600" (click)="toDelete.set(c)" [attr.aria-label]="'Delete ' + c.company"><app-icon name="trash" [size]="16" /></button> }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        <!-- Mobile cards -->
        <ul class="divide-y divide-slate-100 md:hidden dark:divide-white/5" [class.opacity-60]="loading()">
          @for (c of result()?.items; track c.id) {
            <li class="p-4">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0"><p class="truncate font-semibold">{{ c.company }}</p><p class="muted truncate text-sm">{{ c.contactName }} · {{ c.country }}</p></div>
                <app-badge [value]="c.status" />
              </div>
              <div class="mt-3 flex items-center justify-between text-sm">
                <span>{{ c.plan }} · <b>{{ c.mrr | currency:'USD':'symbol':'1.0-0' }}</b>/mo</span>
                @if (auth.canWrite()) {
                  <span class="flex gap-1">
                    <button class="btn-ghost h-10 w-10 !px-0" (click)="openForm(c)" [attr.aria-label]="'Edit ' + c.company"><app-icon name="edit" [size]="16" /></button>
                    @if (auth.isAdmin()) { <button class="btn-ghost h-10 w-10 !px-0 text-rose-600" (click)="toDelete.set(c)" [attr.aria-label]="'Delete ' + c.company"><app-icon name="trash" [size]="16" /></button> }
                  </span>
                }
              </div>
            </li>
          }
        </ul>
        <app-pager [page]="page()" [pageSize]="pageSize" [total]="result()?.total ?? 0" (pageChange)="page.set($event); load()" />
      }
    </div>

    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit customer' : 'Add customer'" (closed)="editing.set(undefined)">
        <form class="grid gap-4 sm:grid-cols-2" [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="sm:col-span-2"><label class="label" for="company">Company</label><input id="company" class="input" formControlName="company"></div>
          <div><label class="label" for="contactName">Contact name</label><input id="contactName" class="input" formControlName="contactName"></div>
          <div><label class="label" for="cemail">Email</label><input id="cemail" type="email" class="input" formControlName="email"></div>
          <div><label class="label" for="country">Country</label><input id="country" class="input" formControlName="country"></div>
          <div><label class="label" for="plan">Plan</label>
            <select id="plan" class="input" formControlName="plan">@for (p of plans; track p) { <option [value]="p">{{ p }}</option> }</select></div>
          <div class="sm:col-span-2"><label class="label" for="cstatus">Status</label>
            <select id="cstatus" class="input" formControlName="status">@for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }</select></div>
          @if (form.touched && form.invalid) { <p class="text-sm text-rose-600 sm:col-span-2">Fill in every field with a valid email address.</p> }
          <div class="flex justify-end gap-2 sm:col-span-2">
            <button type="button" class="btn-ghost" (click)="editing.set(undefined)">Cancel</button>
            <button class="btn-primary" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save customer' }}</button>
          </div>
        </form>
      </app-modal>
    }

    @if (toDelete(); as c) {
      <app-modal title="Delete customer?" (closed)="toDelete.set(null)">
        <p class="muted text-sm">This permanently removes <b class="text-slate-900 dark:text-white">{{ c.company }}</b>. Their past orders stay in your records.</p>
        <div class="mt-6 flex justify-end gap-2">
          <button class="btn-ghost" (click)="toDelete.set(null)">Cancel</button>
          <button class="btn-danger" [disabled]="saving()" (click)="remove(c)">Delete</button>
        </div>
      </app-modal>
    }
  `,
})
export class CustomersPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected auth = inject(AuthService);
  protected plans = PLANS;
  protected statuses: CustomerStatus[] = ['Active', 'Trial', 'Churned'];
  protected pageSize = 10;
  protected page = signal(1);
  protected result = signal<Paged<Customer> | null>(null);
  protected loading = signal(false);
  protected saving = signal(false);
  protected error = signal('');
  protected editing = signal<Customer | null | undefined>(undefined); // undefined = closed, null = new
  protected toDelete = signal<Customer | null>(null);

  protected search = new FormControl('', { nonNullable: true });
  protected status = new FormControl('', { nonNullable: true });
  protected form = inject(FormBuilder).nonNullable.group({
    company: ['', Validators.required],
    contactName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    country: ['', Validators.required],
    plan: ['Pro' as Plan, Validators.required],
    status: ['Trial' as CustomerStatus, Validators.required],
  });

  constructor() {
    const destroy = inject(DestroyRef);
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(destroy)).subscribe(() => { this.page.set(1); this.load(); });
    this.status.valueChanges.pipe(takeUntilDestroyed(destroy)).subscribe(() => { this.page.set(1); this.load(); });
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.api.customers({ search: this.search.value, status: this.status.value, page: this.page(), pageSize: this.pageSize }).subscribe({
      next: r => { this.result.set(r); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); },
    });
  }

  openForm(c?: Customer) {
    this.form.reset(c ? { company: c.company, contactName: c.contactName, email: c.email, country: c.country, plan: c.plan, status: c.status } : undefined);
    this.editing.set(c ?? null);
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const current = this.editing();
    const body = this.form.getRawValue();
    this.saving.set(true);
    (current ? this.api.updateCustomer(current.id, body) : this.api.createCustomer(body)).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.ui.toast(current ? 'Customer updated' : 'Customer added'); this.load(); },
      error: e => { this.saving.set(false); this.ui.toast(errorMessage(e), 'error'); },
    });
  }

  remove(c: Customer) {
    this.saving.set(true);
    this.api.deleteCustomer(c.id).subscribe({
      next: () => { this.saving.set(false); this.toDelete.set(null); this.ui.toast(`${c.company} deleted`); this.load(); },
      error: e => { this.saving.set(false); this.ui.toast(errorMessage(e), 'error'); },
    });
  }
}
