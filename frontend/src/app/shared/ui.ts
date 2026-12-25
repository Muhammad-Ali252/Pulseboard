import { Component, computed, input, output } from '@angular/core';
import { Icon } from './icon';

const BADGE: Record<string, string> = {
  Active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  Paid: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  Trial: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  Pending: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  Churned: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  Failed: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  Refunded: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  Admin: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100',
  Manager: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
  Viewer: 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  Disabled: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
};

@Component({
  selector: 'app-badge',
  template: `<span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap" [class]="cls()">{{ value() }}</span>`,
})
export class Badge {
  value = input.required<string>();
  cls = computed(() => BADGE[this.value()] ?? BADGE['Viewer']);
}

@Component({
  selector: 'app-pager',
  imports: [Icon],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm dark:border-white/10">
      <span class="muted">{{ from() }}–{{ to() }} of {{ total() }}</span>
      <div class="flex items-center gap-2">
        <button class="btn-ghost h-10 w-10 !px-0" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)" aria-label="Previous page"><app-icon name="chevronLeft" [size]="18" /></button>
        <span class="min-w-16 text-center font-medium">{{ page() }} / {{ pages() }}</span>
        <button class="btn-ghost h-10 w-10 !px-0" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)" aria-label="Next page"><app-icon name="chevronRight" [size]="18" /></button>
      </div>
    </div>`,
})
export class Pager {
  page = input.required<number>();
  pageSize = input.required<number>();
  total = input.required<number>();
  pageChange = output<number>();
  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  from = computed(() => (this.total() ? (this.page() - 1) * this.pageSize() + 1 : 0));
  to = computed(() => Math.min(this.total(), this.page() * this.pageSize()));
}

@Component({
  selector: 'app-modal',
  imports: [Icon],
  template: `
    <div class="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" (click)="closed.emit()" (keydown.escape)="closed.emit()">
      <div class="card max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 sm:max-w-lg sm:rounded-2xl sm:p-6" role="dialog" aria-modal="true" [attr.aria-label]="title()" (click)="$event.stopPropagation()">
        <div class="mb-5 flex items-start justify-between gap-4">
          <h2 class="text-lg font-bold">{{ title() }}</h2>
          <button class="btn-ghost h-10 w-10 !px-0" (click)="closed.emit()" aria-label="Close"><app-icon name="close" [size]="18" /></button>
        </div>
        <ng-content />
      </div>
    </div>`,
})
export class Modal {
  title = input.required<string>();
  closed = output<void>();
}

@Component({
  selector: 'app-empty',
  template: `<div class="px-6 py-14 text-center"><p class="font-semibold">{{ title() }}</p><p class="muted mt-1 text-sm">{{ hint() }}</p></div>`,
})
export class Empty {
  title = input('Nothing here yet');
  hint = input('');
}
