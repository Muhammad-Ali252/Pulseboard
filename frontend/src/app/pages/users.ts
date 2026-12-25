import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/http.interceptors';
import { Paged, Role, User } from '../core/models';
import { UiService } from '../core/ui.service';
import { Icon } from '../shared/icon';
import { Badge, Modal, Pager } from '../shared/ui';

@Component({
  selector: 'app-users',
  imports: [ReactiveFormsModule, Icon, Badge, Modal, Pager, DatePipe],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Team</h1>
        <p class="muted mt-1">Who can sign in, and what each person is allowed to do.</p>
      </div>
      <button class="btn-primary" (click)="openForm()"><app-icon name="plus" [size]="18" /> Invite member</button>
    </div>

    <section class="mt-6 grid gap-3 sm:grid-cols-3">
      @for (r of roles; track r.role) {
        <div class="card p-4"><app-badge [value]="r.role" /><p class="muted mt-2 text-sm">{{ r.text }}</p></div>
      }
    </section>

    <div class="card mt-4 overflow-hidden">
      @if (error()) {
        <div class="p-6 text-center text-sm" role="alert"><p class="text-rose-600">{{ error() }}</p><button class="btn-ghost mt-3" (click)="load()">Retry</button></div>
      } @else {
        <div class="overflow-x-auto" [class.opacity-60]="loading()">
          <table class="w-full min-w-[620px]">
            <thead class="bg-slate-50 dark:bg-white/5"><tr><th class="th">Member</th><th class="th">Role</th><th class="th">Status</th><th class="th">Last sign-in</th><th class="th text-right">Actions</th></tr></thead>
            <tbody class="divide-y divide-slate-100 dark:divide-white/5">
              @for (u of result()?.items; track u.id) {
                <tr>
                  <td class="td"><p class="font-semibold">{{ u.name }} @if (u.id === auth.user()?.id) { <span class="muted text-xs font-normal">(you)</span> }</p><p class="muted text-xs">{{ u.email }}</p></td>
                  <td class="td"><app-badge [value]="u.role" /></td>
                  <td class="td"><app-badge [value]="u.isActive ? 'Active' : 'Disabled'" /></td>
                  <td class="td muted">{{ u.lastLoginAt ? (u.lastLoginAt | date:'MMM d, h:mm a') : 'Never' }}</td>
                  <td class="td text-right whitespace-nowrap">
                    <button class="btn-ghost h-9 w-9 !px-0" (click)="openForm(u)" [attr.aria-label]="'Edit ' + u.name"><app-icon name="edit" [size]="16" /></button>
                    @if (u.id !== 1) { <button class="btn-ghost ml-1 h-9 w-9 !px-0 text-rose-600" (click)="toDelete.set(u)" [attr.aria-label]="'Remove ' + u.name"><app-icon name="trash" [size]="16" /></button> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [pageSize]="pageSize" [total]="result()?.total ?? 0" (pageChange)="page.set($event); load()" />
      }
    </div>

    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit member' : 'Invite member'" (closed)="editing.set(undefined)">
        <form class="space-y-4" [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div><label class="label" for="uname">Full name</label><input id="uname" class="input" formControlName="name"></div>
          <div><label class="label" for="uemail">Email</label><input id="uemail" type="email" class="input" formControlName="email" [readonly]="!!editing()"></div>
          <div><label class="label" for="urole">Role</label>
            <select id="urole" class="input" formControlName="role">@for (r of roles; track r.role) { <option [value]="r.role">{{ r.role }}</option> }</select></div>
          @if (editing()) {
            <label class="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" class="h-5 w-5 accent-brand-600" formControlName="isActive"> Account active</label>
          } @else {
            <p class="muted text-xs">New members sign in with the temporary password Welcome&#64;123.</p>
          }
          @if (form.touched && form.invalid) { <p class="text-sm text-rose-600">Enter a name and a valid email address.</p> }
          <div class="flex justify-end gap-2"><button type="button" class="btn-ghost" (click)="editing.set(undefined)">Cancel</button><button class="btn-primary" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button></div>
        </form>
      </app-modal>
    }

    @if (toDelete(); as u) {
      <app-modal title="Remove member?" (closed)="toDelete.set(null)">
        <p class="muted text-sm"><b class="text-slate-900 dark:text-white">{{ u.name }}</b> will lose access immediately.</p>
        <div class="mt-6 flex justify-end gap-2"><button class="btn-ghost" (click)="toDelete.set(null)">Cancel</button><button class="btn-danger" [disabled]="saving()" (click)="remove(u)">Remove</button></div>
      </app-modal>
    }
  `,
})
export class UsersPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected auth = inject(AuthService);
  protected roles: { role: Role; text: string }[] = [
    { role: 'Admin', text: 'Full access, including team management and deleting records.' },
    { role: 'Manager', text: 'Can add and edit customers and update order status.' },
    { role: 'Viewer', text: 'Read-only access to dashboards, customers and reports.' },
  ];
  protected pageSize = 10;
  protected page = signal(1);
  protected result = signal<Paged<User> | null>(null);
  protected loading = signal(false);
  protected saving = signal(false);
  protected error = signal('');
  protected editing = signal<User | null | undefined>(undefined);
  protected toDelete = signal<User | null>(null);
  protected form = inject(FormBuilder).nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    role: ['Viewer' as Role, Validators.required],
    isActive: [true],
  });

  constructor() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.api.users({ page: this.page(), pageSize: this.pageSize }).subscribe({
      next: r => { this.result.set(r); this.loading.set(false); },
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); },
    });
  }

  openForm(u?: User) {
    this.form.reset(u ? { name: u.name, email: u.email, role: u.role, isActive: u.isActive } : undefined);
    this.editing.set(u ?? null);
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const current = this.editing();
    const { name, email, role, isActive } = this.form.getRawValue();
    this.saving.set(true);
    (current ? this.api.updateUser(current.id, { name, role, isActive }) : this.api.createUser({ name, email, role })).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.ui.toast(current ? 'Member updated' : 'Invitation sent'); this.load(); },
      error: e => { this.saving.set(false); this.ui.toast(errorMessage(e), 'error'); },
    });
  }

  remove(u: User) {
    this.saving.set(true);
    this.api.deleteUser(u.id).subscribe({
      next: () => { this.saving.set(false); this.toDelete.set(null); this.ui.toast(`${u.name} removed`); this.load(); },
      error: e => { this.saving.set(false); this.ui.toast(errorMessage(e), 'error'); },
    });
  }
}
