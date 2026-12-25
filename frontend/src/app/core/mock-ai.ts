import { DemoDb } from './mock-db';
import { AiStatus, AskResponse, ChartSpec, CustomerStatus, OrderStatus, PLAN_PRICE, PLANS } from './models';

/**
 * Demo-mode "Ask your data" for the browser-only live demo. It mirrors the API's DemoAssistant:
 * the same four read-only tools, the same keyword routing and the same kind of answer,
 * so the drawer works on Cloudflare Pages without a backend.
 */

const DAILY_LIMIT = 20;
const MAX_QUESTION = 300;
const KEY = 'pulseboard.ai.v1';
const DAY = 86_400_000;

type Input = { from?: string; to?: string; group_by?: string; limit?: number };
interface Result { chart: ChartSpec | null; summary: string; headline: string }
export class AiMockError { constructor(public status: number, public message: string) {} }

// ---- daily limit, kept per browser ----
function todayKey() { return new Date().toISOString().slice(0, 10); }
function used(): number {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { day: string; used: number } | null;
    return s?.day === todayKey() ? s.used : 0;
  } catch { return 0; }
}
function setUsed(n: number) { try { localStorage.setItem(KEY, JSON.stringify({ day: todayKey(), used: n })); } catch { /* ignore */ } }

export function aiStatus(): AiStatus {
  return { mode: 'demo', remainingToday: Math.max(0, DAILY_LIMIT - used()), dailyLimit: DAILY_LIMIT, maxQuestionLength: MAX_QUESTION };
}

export function ask(db: DemoDb, question: unknown): AskResponse {
  const q = String(question ?? '').trim();
  if (!q) throw new AiMockError(400, 'Please type a question.');
  if (q.length > MAX_QUESTION) throw new AiMockError(400, `Please keep the question under ${MAX_QUESTION} characters.`);
  const n = used();
  if (n >= DAILY_LIMIT) throw new AiMockError(429, "You have used all of today's AI questions. Please try again tomorrow.");
  setUsed(n + 1);

  const today = startOfDay(new Date());
  const [tool, input] = route(q, today);
  const r = run(db, tool, input, today);
  return { answer: r.headline, chart: r.chart, toolCalls: [{ name: tool, summary: r.summary }], mode: 'demo', remainingToday: DAILY_LIMIT - n - 1 };
}

// ---- routing (same rules as DemoAssistant.Route on the server) ----
const MONTHLY = ['by month', 'monthly', 'per month', 'each month', 'every month', 'trend', 'growth', 'grow', 'over time', 'change'];
function route(question: string, today: Date): [string, Input] {
  const q = question.toLowerCase();
  const has = (...w: string[]) => w.some(x => q.includes(x));
  const byMonth = has(...MONTHLY);
  const input: Input = {};
  let [from, to] = period(q, today);
  const addRange = () => { if (from) input.from = ymd(from); if (to) input.to = ymd(to); };

  if (has('churn', 'cancel', 'lost', 'lose', 'left us', 'leaving')) return ['get_customers', { group_by: 'status' }];

  const top = /top\s*(\d{1,2})/.exec(q);
  if (top || (has('top', 'best', 'biggest', 'largest', 'highest', 'most valuable') && has('customer', 'client', 'account', 'compan'))) {
    input.limit = top ? +top[1] : 5;
    addRange();
    return ['top_customers', input];
  }
  if (has('order', 'refund', 'failed', 'pending', 'payment', 'invoice')) { addRange(); return ['get_order_stats', input]; }

  if (has('customer', 'client', 'signup', 'sign up', 'signed up', 'subscriber') && !has('revenue', 'sales', 'earn', 'income')) {
    input.group_by = has('country', 'countries', 'where', 'region') ? 'country'
      : has('status', 'active', 'trial') ? 'status'
      : byMonth || has('new', 'signup', 'sign up', 'signed up') ? 'signup_month' : 'plan';
    return ['get_customers', input];
  }

  input.group_by = has('plan') ? 'plan' : has('country', 'countries', 'region') ? 'country'
    : byMonth ? 'month' : 'none';
  if (input.group_by === 'month' && !from) { from = monthStart(today, -11); to = today; }
  addRange();
  return ['get_revenue', input];
}

function period(q: string, today: Date): [Date | null, Date | null] {
  const m = /(\d{1,4})\s*(day|week|month|year)s?/.exec(q);
  if (m) {
    const n = Math.min(1825, Math.max(1, +m[1]));
    const from = m[2] === 'day' ? addDays(today, 1 - n) : m[2] === 'week' ? addDays(today, 1 - 7 * n)
      : m[2] === 'year' ? addDays(new Date(Date.UTC(today.getUTCFullYear() - n, today.getUTCMonth(), today.getUTCDate())), 1)
      : addDays(monthStart(today, -n, today.getUTCDate()), 1);
    return [from, today];
  }
  if (q.includes('this month')) return [monthStart(today, 0), today];
  if (q.includes('last month')) return [monthStart(today, -1), addDays(monthStart(today, 0), -1)];
  if (q.includes('this year')) return [new Date(Date.UTC(today.getUTCFullYear(), 0, 1)), today];
  if (q.includes('last year')) return [new Date(Date.UTC(today.getUTCFullYear() - 1, 0, 1)), new Date(Date.UTC(today.getUTCFullYear() - 1, 11, 31))];
  if (q.includes('this week') || q.includes('last week')) return [addDays(today, -6), today];
  return [null, null];
}

// ---- the four tools ----
function run(db: DemoDb, tool: string, input: Input, today: Date): Result {
  const from = input.from ? new Date(input.from + 'T00:00:00Z') : addDays(today, -89);
  const to = input.to ? new Date(input.to + 'T00:00:00Z') : today;
  const end = addDays(to, 1).getTime();
  const inRange = (iso: string) => { const t = new Date(iso).getTime(); return t >= from.getTime() && t < end; };
  const range = `${ymd(from)} to ${ymd(to)}`;

  switch (tool) {
    case 'get_revenue': {
      const paid = db.orders.filter(o => o.status === 'Paid' && inRange(o.createdAt));
      const total = sum(paid.map(o => o.amount));
      let headline = `Paid revenue from ${range} was ${usd(total)} from ${paid.length} paid orders.`;
      const g = input.group_by ?? 'none';
      if (g === 'none') return { chart: null, summary: `total revenue, ${range}`, headline };

      let groups: [string, number][];
      if (g === 'month') {
        groups = months(from, to).map(m => [monthLabel(m), sum(paid.filter(o => sameMonth(o.createdAt, m)).map(o => o.amount))]);
      } else if (g === 'plan') {
        groups = PLANS.map(p => [p, sum(paid.filter(o => o.plan === p).map(o => o.amount))] as [string, number]).sort((a, b) => b[1] - a[1]);
      } else {
        const country = new Map(db.customers.map(c => [c.id, c.country]));
        const by = new Map<string, number>();
        for (const o of paid) { const k = country.get(o.customerId) ?? 'Unknown (deleted customer)'; by.set(k, (by.get(k) ?? 0) + o.amount); }
        groups = [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      }
      if (g !== 'month' && groups[0]?.[1] > 0) headline += ` The largest share was ${groups[0][0]} with ${usd(groups[0][1])}.`;
      return { chart: chart(g === 'month' ? 'line' : 'bar', `Revenue by ${g}`, groups, 'usd'), summary: `revenue by ${g}, ${range}`, headline };
    }

    case 'get_customers': {
      const g = input.group_by ?? 'plan';
      const signFrom = g === 'signup_month' ? monthStart(today, -11) : null;
      const list = db.customers.filter(c => !signFrom || new Date(c.createdAt).getTime() >= signFrom.getTime());
      const mrr = (s: CustomerStatus, p: keyof typeof PLAN_PRICE) => (s === 'Active' ? PLAN_PRICE[p] : 0);
      const count = (s: CustomerStatus) => list.filter(c => c.status === s).length;
      const churnRate = list.length ? Math.round((1000 * count('Churned')) / list.length) / 10 : 0;
      let groups: [string, number][];
      if (g === 'country') {
        const by = new Map<string, number>();
        for (const c of list) by.set(c.country, (by.get(c.country) ?? 0) + 1);
        groups = [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      } else if (g === 'status') {
        groups = (['Active', 'Trial', 'Churned'] as CustomerStatus[]).map(s => [s, count(s)]);
      } else if (g === 'signup_month') {
        groups = months(signFrom!, today).map(m => [monthLabel(m), list.filter(c => sameMonth(c.createdAt, m)).length]);
      } else {
        groups = PLANS.map(p => [p, list.filter(c => c.plan === p).length]);
      }
      const scope = signFrom ? `customers who signed up from ${ymd(signFrom)}` : 'all customers';
      let headline = `${scope[0].toUpperCase() + scope.slice(1)}: ${list.length} in total (${count('Active')} active, ${count('Trial')} on trial, ${count('Churned')} churned), ` +
        `MRR ${usd(sum(list.map(c => mrr(c.status, c.plan))))}, churn rate ${churnRate}%.`;
      if (g === 'plan' || g === 'country') {
        const top = [...groups].sort((a, b) => b[1] - a[1])[0];
        if (top?.[1]) headline += ` The largest group is ${top[0]} with ${top[1]}.`;
      }
      const label = g.replace('_', ' ');
      return { chart: chart(g === 'signup_month' ? 'line' : 'bar', `Customers by ${label}`, groups, 'count'), summary: `customers by ${label}, ${scope}`, headline };
    }

    case 'get_order_stats': {
      const orders = db.orders.filter(o => inRange(o.createdAt));
      const statuses: OrderStatus[] = ['Paid', 'Pending', 'Failed', 'Refunded'];
      const n = (s: OrderStatus) => orders.filter(o => o.status === s).length;
      const amt = (s: OrderStatus) => sum(orders.filter(o => o.status === s).map(o => o.amount));
      const avg = n('Paid') ? Math.round((amt('Paid') / n('Paid')) * 100) / 100 : 0;
      const newCustomers = db.customers.filter(c => inRange(c.createdAt)).length;
      const headline = `From ${range} there were ${orders.length} orders: ${n('Paid')} paid, ${n('Pending')} pending, ${n('Failed')} failed and ${n('Refunded')} refunded ` +
        `(${usd(amt('Refunded'))} refunded). The average paid order was ${usd(avg)} and ${newCustomers} new customers signed up.`;
      return { chart: chart('bar', 'Orders by status', statuses.map(s => [s, n(s)]), 'count'), summary: `order stats, ${range}`, headline };
    }

    default: { // top_customers
      const limit = Math.min(10, Math.max(1, Math.round(input.limit ?? 5)));
      const by = new Map<string, number>();
      for (const o of db.orders) if (o.status === 'Paid' && inRange(o.createdAt)) by.set(o.customerName, (by.get(o.customerName) ?? 0) + o.amount);
      const top = [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
      const headline = top.length ? `The top customer from ${range} was ${top[0][0]} with ${usd(top[0][1])} in paid revenue.` : `No paid orders from ${range}.`;
      return { chart: chart('bar', 'Top customers by revenue', top, 'usd'), summary: `top ${limit} customers, ${range}`, headline };
    }
  }
}

// ---- helpers ----
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const chart = (type: 'line' | 'bar', title: string, g: [string, number][], unit: 'usd' | 'count'): ChartSpec =>
  ({ type, title, labels: g.map(x => x[0]), values: g.map(x => x[1]), unit });
const usd = (v: number) => '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const monthStart = (d: Date, offset: number, day = 1) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, day));
const sameMonth = (iso: string, m: Date) => { const d = new Date(iso); return d.getUTCFullYear() === m.getUTCFullYear() && d.getUTCMonth() === m.getUTCMonth(); };
const monthLabel = (m: Date) => m.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
function months(from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let m = monthStart(from, 0); m <= to && out.length < 61; m = monthStart(m, 1)) out.push(m);
  return out;
}
