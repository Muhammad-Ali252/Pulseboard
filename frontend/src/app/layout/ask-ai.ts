import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, OnInit, afterNextRender, computed, inject, output, signal, viewChild } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ApiService } from '../core/api.service';
import { errorMessage } from '../core/http.interceptors';
import { AiStatus, ChartSpec, ToolCall } from '../core/models';
import { ChartView } from '../shared/chart';
import { Icon } from '../shared/icon';

interface Message {
  role: 'user' | 'assistant' | 'error';
  text: string;
  chart?: ChartConfiguration;
  chartTitle?: string;
  calls?: ToolCall[];
  retry?: string; // the question to send again (only for "AI unavailable" errors)
}

const SUGGESTIONS = [
  'How did revenue change month by month?',
  'Which plan earns the most revenue?',
  'Who are our top 5 customers?',
  "What's our churn rate?",
  'How many refunds did we have last month?',
  'Customers by country',
];

/** "Ask your data": a bottom sheet on phones, a right-hand drawer from tablet width up. */
@Component({
  selector: 'app-ask-ai',
  imports: [ChartView, Icon],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  styles: `
    @keyframes sheet-in { from { transform: translateY(100%); } to { transform: none; } }
    @keyframes drawer-in { from { transform: translateX(100%); } to { transform: none; } }
    @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes dot { 0%, 80%, 100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-3px); } }
    .scrim { animation: fade-in .25s ease both; }
    .panel { animation: sheet-in .38s cubic-bezier(.2,.8,.2,1) both; }
    @media (min-width: 768px) { .panel { animation-name: drawer-in; } }
    .dot { animation: dot 1.2s infinite ease-in-out; }
    .msg { animation: fade-in .3s ease both; }
  `,
  template: `
    <div class="fixed inset-0 z-50">
      <div class="scrim absolute inset-0 bg-slate-950/60 backdrop-blur-sm" (click)="closed.emit()"></div>

      <aside class="panel absolute inset-x-0 bottom-0 flex h-[92dvh] flex-col overflow-hidden rounded-t-[28px] border-t border-slate-200 bg-white shadow-[0_-24px_60px_-20px_rgba(0,0,0,.6)]
          dark:border-white/10 dark:bg-ink-900 md:inset-y-0 md:right-0 md:left-auto md:h-full md:w-[440px] md:rounded-none md:border-t-0 md:border-l"
        role="dialog" aria-modal="true" aria-labelledby="ask-ai-title">
        <div class="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(360px_200px_at_20%_0%,rgba(124,92,255,.22),transparent_70%)]"></div>
        <div class="relative mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-white/15 md:hidden" aria-hidden="true"></div>

        <!-- Header -->
        <header class="relative flex shrink-0 items-start gap-3 border-b border-slate-200 px-5 pt-3 pb-4 dark:border-white/[.07] md:pt-5">
          <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-sky-400 text-ink-950 shadow-[0_0_24px_rgba(124,92,255,.45)]">
            <app-icon name="sparkles" [size]="20" />
          </span>
          <div class="min-w-0 flex-1">
            <h2 id="ask-ai-title" class="text-base font-bold tracking-tight">Ask your data</h2>
            <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              @if (status(); as s) {
                @if (s.mode === 'claude') {
                  <span class="inline-flex items-center gap-1 rounded-full bg-brand-500/15 px-2 py-0.5 font-semibold text-brand-700 dark:text-brand-300">Powered by Claude</span>
                } @else {
                  <span class="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300"
                    title="No AI key is set, so simple keyword rules pick the query. The numbers are still real.">Demo mode</span>
                }
                <span class="muted">{{ s.remainingToday }} of {{ s.dailyLimit }} questions left today</span>
              } @else if (statusError()) {
                <span class="text-rose-600 dark:text-rose-400">{{ statusError() }}</span>
              } @else {
                <span class="skeleton h-4 w-40"></span>
              }
            </div>
          </div>
          <button class="btn-ghost h-10 w-10 shrink-0 !px-0" (click)="closed.emit()" aria-label="Close"><app-icon name="close" [size]="18" /></button>
        </header>

        <!-- Conversation -->
        <div #scroller class="relative flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5" aria-live="polite">
          @if (messages().length === 0) {
            <div class="msg">
              <p class="text-[15px] font-semibold">What would you like to know?</p>
              <p class="muted mt-1 text-sm leading-relaxed">Ask about revenue, customers, orders or churn. Answers come only from your Pulseboard data.</p>
              <div class="mt-4 flex flex-wrap gap-2">
                @for (s of suggestions; track s) {
                  <button type="button" (click)="send(s)" [disabled]="!canAsk()"
                    class="min-h-10 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-left text-[13px] font-medium text-slate-700 transition hover:border-brand-400 hover:text-brand-700 disabled:opacity-50
                      dark:border-white/10 dark:bg-white/[.04] dark:text-slate-200 dark:hover:border-brand-400/60 dark:hover:bg-brand-500/10 dark:hover:text-white">{{ s }}</button>
                }
              </div>
            </div>
          }

          @for (m of messages(); track $index) {
            @switch (m.role) {
              @case ('user') {
                <div class="msg flex justify-end">
                  <p class="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-b from-brand-500 to-brand-600 px-4 py-2.5 text-sm leading-relaxed break-words text-white shadow-[0_8px_24px_-12px_rgba(124,92,255,.8)]">{{ m.text }}</p>
                </div>
              }
              @case ('assistant') {
                <div class="msg flex items-start gap-2.5">
                  <span class="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-300"><app-icon name="sparkles" [size]="15" /></span>
                  <div class="card min-w-0 flex-1 rounded-2xl rounded-tl-md p-4">
                    <p class="text-sm leading-relaxed break-words whitespace-pre-line">{{ m.text }}</p>
                    @if (m.chart) {
                      <p class="muted mt-4 text-xs font-semibold">{{ m.chartTitle }}</p>
                      <app-chart class="mt-2 h-48" [config]="m.chart" [label]="m.chartTitle ?? 'Chart'" />
                    }
                    @if (m.calls?.length) {
                      <p class="muted mt-3 flex items-start gap-1.5 border-t border-slate-200 pt-3 text-xs dark:border-white/[.07]">
                        <app-icon name="search" [size]="13" class="mt-px" /> <span>Looked at: {{ describe(m.calls!) }}</span>
                      </p>
                    }
                  </div>
                </div>
              }
              @case ('error') {
                <div class="msg rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300" role="alert">
                  {{ m.text }}
                  @if (m.retry && $last) {
                    <button type="button" class="mt-2 block font-semibold underline underline-offset-2" (click)="send(m.retry)" [disabled]="!canAsk()">Try again</button>
                  }
                </div>
              }
            }
          }

          @if (busy()) {
            <div class="msg flex items-center gap-2.5" aria-label="Looking at your data">
              <span class="grid h-7 w-7 place-items-center rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-300"><app-icon name="sparkles" [size]="15" /></span>
              <span class="flex gap-1">
                <span class="dot h-1.5 w-1.5 rounded-full bg-brand-400"></span>
                <span class="dot h-1.5 w-1.5 rounded-full bg-brand-400 [animation-delay:.15s]"></span>
                <span class="dot h-1.5 w-1.5 rounded-full bg-brand-400 [animation-delay:.3s]"></span>
              </span>
              <span class="muted text-xs">Looking at your data…</span>
            </div>
          }
        </div>

        <!-- Composer -->
        <form class="relative shrink-0 border-t border-slate-200 bg-white/80 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-xl dark:border-white/[.07] dark:bg-ink-900/80 sm:px-5" (submit)="submit($event)">
          @if (limitReached()) {
            <p class="mb-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">You've used today's questions. The limit resets tomorrow.</p>
          }
          <div class="flex items-end gap-2">
            <label for="ask-ai-input" class="sr-only">Your question</label>
            <textarea #box id="ask-ai-input" rows="1" class="input max-h-32 min-h-11 resize-none py-2.5 leading-snug" placeholder="Ask a question about your data…"
              [attr.maxlength]="maxLength()" [disabled]="!canAsk()" [value]="draft()" (input)="onInput(box)" (keydown.enter)="onEnter($event)"></textarea>
            <button type="submit" class="btn-primary h-11 w-11 shrink-0 !px-0" [disabled]="!canAsk() || !draft().trim()" aria-label="Send question">
              <app-icon name="send" [size]="18" />
            </button>
          </div>
          <p class="muted mt-1.5 flex justify-between gap-3 text-[11px]">
            <span>Read-only · uses only your dashboard data</span>
            <span [class.text-amber-600]="draft().length > maxLength() - 30">{{ draft().length }}/{{ maxLength() }}</span>
          </p>
        </form>
      </aside>
    </div>
  `,
})
export class AskAi implements OnInit {
  readonly closed = output<void>();

  private api = inject(ApiService);
  private destroyRef = inject(DestroyRef);
  private scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private box = viewChild<ElementRef<HTMLTextAreaElement>>('box');

  protected suggestions = SUGGESTIONS;
  protected status = signal<AiStatus | null>(null);
  protected statusError = signal('');
  protected messages = signal<Message[]>([]);
  protected busy = signal(false);
  protected draft = signal('');

  // The limits come from the API (/ai/status); nothing is hardcoded here.
  protected maxLength = computed(() => this.status()?.maxQuestionLength ?? 0);
  protected limitReached = computed(() => this.status()?.remainingToday === 0);
  protected canAsk = computed(() => !!this.status() && !this.busy() && !this.limitReached());

  constructor() {
    // Keep the page behind the sheet from scrolling on phones.
    const body = document.body.style;
    const previous = body.overflow;
    body.overflow = 'hidden';
    this.destroyRef.onDestroy(() => (body.overflow = previous));
    afterNextRender(() => {
      if (window.matchMedia('(min-width: 768px)').matches) this.box()?.nativeElement.focus();
    });
  }

  ngOnInit() {
    this.api.aiStatus().subscribe({
      next: s => this.status.set(s),
      error: err => this.statusError.set(errorMessage(err)),
    });
  }

  protected onInput(box: HTMLTextAreaElement) {
    this.draft.set(box.value);
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, 128)}px`;
  }

  protected onEnter(e: Event) {
    const k = e as KeyboardEvent;
    if (k.shiftKey || k.isComposing) return;
    k.preventDefault();
    this.send(this.draft());
  }

  protected submit(e: Event) {
    e.preventDefault();
    this.send(this.draft());
  }

  protected send(text: string) {
    const question = text.trim();
    if (!question || !this.canAsk()) return;
    this.draft.set('');
    const box = this.box()?.nativeElement;
    if (box) box.style.height = '';
    this.messages.update(m => [...m, { role: 'user', text: question }]);
    this.busy.set(true);
    this.scrollDown();

    this.api.ask(question).subscribe({
      next: r => {
        this.messages.update(m => [...m, {
          role: 'assistant', text: r.answer, calls: r.toolCalls,
          chart: r.chart?.values.length ? toChart(r.chart) : undefined, chartTitle: r.chart?.title,
        }]);
        this.status.update(s => (s ? { ...s, mode: r.mode, remainingToday: r.remainingToday } : s));
        this.done();
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 429) this.status.update(s => (s ? { ...s, remainingToday: 0 } : s));
        const text = err.status === 503 && !err.error?.message ? 'The AI service is not available right now. Please try again.' : errorMessage(err);
        this.messages.update(m => [...m, { role: 'error', text, retry: err.status === 503 || err.status === 0 ? question : undefined }]);
        this.done();
      },
    });
  }

  protected describe(calls: ToolCall[]) {
    return calls.map(c => c.summary).join('; ');
  }

  private done() {
    this.busy.set(false);
    this.scrollDown();
  }

  private scrollDown() {
    setTimeout(() => {
      const el = this.scroller()?.nativeElement;
      el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    });
  }
}

/** Turns the API's small chart spec into a Chart.js config in the dashboard's style. */
function toChart(spec: ChartSpec): ChartConfiguration {
  const money = spec.unit === 'usd';
  const format = (v: number) =>
    money ? '$' + v.toLocaleString('en-US', { notation: v >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }) : v.toLocaleString('en-US');
  const line = spec.type === 'line';
  // Long names (customers, countries) read better as horizontal bars on a phone.
  const horizontal = !line && spec.labels.some(l => l.length > 9);
  const value = { beginAtZero: true, grid: { color: 'rgba(148,163,184,.12)' }, ticks: { maxTicksLimit: 5, maxRotation: 0, autoSkip: true, callback: (v: string | number) => format(+v) } };
  const category = { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: horizontal ? 10 : 6 } };

  return {
    type: spec.type,
    data: {
      labels: spec.labels,
      datasets: [{
        label: spec.title,
        data: spec.values,
        borderColor: '#9b85ff',
        backgroundColor: line ? 'rgba(124,92,255,.16)' : 'rgba(124,92,255,.8)',
        hoverBackgroundColor: '#9b85ff',
        fill: line,
        tension: 0.35,
        pointRadius: 2.5,
        pointBackgroundColor: '#9b85ff',
        borderWidth: line ? 2 : 0,
        borderRadius: 6,
        maxBarThickness: 26,
      }],
    },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ' ' + format(Number(horizontal ? ctx.parsed.x : ctx.parsed.y)) } },
      },
      scales: horizontal ? { x: value, y: category } : { x: category, y: value },
    },
  } as ChartConfiguration;
}
