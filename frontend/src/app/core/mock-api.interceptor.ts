import { HttpErrorResponse, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, delay, dematerialize, materialize, of, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AiMockError, aiStatus, ask } from './mock-ai';
import { DemoDb, loadDb, resetDb, saveDb } from './mock-db';
import { Customer, DashboardSummary, MonthlyReportRow, Order, Paged, Plan, PLAN_PRICE, PLANS, Role, User } from './models';

/**
 * Fake backend used for the live demo. It answers the exact same routes and JSON shapes
 * as the real ASP.NET Core API, so switching `environment.useMock` to false needs no other change.
 */
let db: DemoDb = loadDb();

type Handler = (req: HttpRequest<any>, m: RegExpMatchArray, role: Role | null) => unknown;
interface Route { method: string; path: RegExp; handler: Handler; roles?: Role[] }

const ok = (body: unknown) => of(new HttpResponse({ status: 200, body }));
class ApiError { constructor(public status: number, public message: string) {} }
const fail = (status: number, message: string): never => { throw new ApiError(status, message); };
const write = <T>(v: T) => { saveDb(db); return v; };

const WRITE: Role[] = ['Admin', 'Manager'];
const ADMIN: Role[] = ['Admin'];

function paged<T>(items: T[], req: HttpRequest<any>): Paged<T> {
  const page = Math.max(1, +(req.params.get('page') ?? 1));
  const pageSize = Math.min(100, Math.max(1, +(req.params.get('pageSize') ?? 10)));
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize };
}

function matches(text: string, q: string | null) {
  return !q || text.toLowerCase().includes(q.toLowerCase());
}

function pct(now: number, prev: number) {
  return prev === 0 ? 0 : Math.round(((now - prev) / prev) * 1000) / 10;
}

function log(role: Role | null, action: string, target: string) {
  const name = db.users.find(u => u.role === role)?.name ?? 'Someone';
  db.activity.unshift({ id: Date.now(), userName: name, action, target, createdAt: new Date().toISOString() });
  db.activity = db.activity.slice(0, 50);
}

function monthKey(d: Date) {
  return d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
}

function lastMonths(count: number) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1));
}

function summary(): DashboardSummary {
  const now = Date.now(), d30 = now - 30 * 864e5, d60 = now - 60 * 864e5;
  const t = (s: string) => new Date(s).getTime();
  const paid = db.orders.filter(o => o.status === 'Paid');
  const rev = (a: number, b: number) => paid.filter(o => t(o.createdAt) >= a && t(o.createdAt) < b).reduce((s, o) => s + o.amount, 0);
  const newC = (a: number, b: number) => db.customers.filter(c => t(c.createdAt) >= a && t(c.createdAt) < b).length;
  const active = db.customers.filter(c => c.status === 'Active');
  const activePrev = active.filter(c => t(c.createdAt) < d30).length;
  const churn = (list: Customer[]) => list.length ? (list.filter(c => c.status === 'Churned').length / list.length) * 100 : 0;
  const churnNow = churn(db.customers), churnPrev = churn(db.customers.filter(c => t(c.createdAt) < d30));

  const months = lastMonths(12).map(m => ({ key: monthKey(m), revenue: 0 }));
  for (const o of paid) {
    const k = monthKey(new Date(o.createdAt));
    const m = months.find(x => x.key === k);
    if (m) m.revenue += o.amount;
  }

  return {
    revenue: { value: rev(d30, now + 1), change: pct(rev(d30, now + 1), rev(d60, d30)) },
    activeSubscriptions: { value: active.length, change: pct(active.length, activePrev) },
    newCustomers: { value: newC(d30, now + 1), change: pct(newC(d30, now + 1), newC(d60, d30)) },
    churnRate: { value: Math.round(churnNow * 10) / 10, change: Math.round((churnNow - churnPrev) * 10) / 10 },
    revenueByMonth: months.map(m => ({ month: m.key, revenue: m.revenue })),
    planBreakdown: PLANS.map(plan => ({ plan, count: active.filter(c => c.plan === plan).length })),
    recentOrders: db.orders.slice(0, 6),
    recentActivity: db.activity.slice(0, 6),
  };
}

function report(): MonthlyReportRow[] {
  return lastMonths(12).map(m => {
    const k = monthKey(m);
    const inMonth = (s: string) => monthKey(new Date(s)) === k;
    const orders = db.orders.filter(o => inMonth(o.createdAt));
    return {
      month: k,
      revenue: orders.filter(o => o.status === 'Paid').reduce((s, o) => s + o.amount, 0),
      orders: orders.length,
      newCustomers: db.customers.filter(c => inMonth(c.createdAt)).length,
      refunds: orders.filter(o => o.status === 'Refunded').reduce((s, o) => s + o.amount, 0),
    };
  });
}

function publicUser(u: DemoDb['users'][number]): User {
  const { password, ...rest } = u;
  return rest;
}

function requireFields(body: Record<string, unknown>, fields: string[]) {
  const missing = fields.filter(f => !String(body?.[f] ?? '').trim());
  if (missing.length) fail(400, `Missing required field(s): ${missing.join(', ')}`);
}

const routes: Route[] = [
  {
    method: 'POST', path: /^\/auth\/login$/, handler: req => {
      const { email, password } = req.body ?? {};
      const u = db.users.find(x => x.email.toLowerCase() === String(email ?? '').toLowerCase());
      if (!u || u.password !== password) return fail(401, 'Invalid email or password.');
      if (!u.isActive) return fail(403, 'This account is disabled.');
      u.lastLoginAt = new Date().toISOString();
      write(null);
      const expiresAt = new Date(Date.now() + 8 * 3600e3).toISOString();
      const token = 'mock.' + btoa(JSON.stringify({ sub: u.id, role: u.role, exp: expiresAt }));
      return { token, expiresAt, user: { id: u.id, name: u.name, email: u.email, role: u.role } };
    },
  },
  { method: 'GET', path: /^\/dashboard\/summary$/, handler: () => summary() },
  { method: 'GET', path: /^\/reports\/monthly$/, handler: () => report() },
  { method: 'GET', path: /^\/activity$/, handler: () => db.activity.slice(0, 30) },

  // Users (Admin only)
  { method: 'GET', path: /^\/users$/, roles: ADMIN, handler: req => paged(db.users.filter(u => matches(u.name + u.email, req.params.get('search'))).map(publicUser), req) },
  {
    method: 'POST', path: /^\/users$/, roles: ADMIN, handler: (req, _m, role) => {
      requireFields(req.body, ['name', 'email', 'role']);
      if (db.users.some(u => u.email.toLowerCase() === req.body.email.toLowerCase())) fail(409, 'A user with this email already exists.');
      const u = { id: Math.max(...db.users.map(x => x.id)) + 1, name: req.body.name, email: req.body.email, role: req.body.role, password: 'Welcome@123', isActive: true, lastLoginAt: null, createdAt: new Date().toISOString() };
      db.users.push(u); log(role, 'invited user', u.name);
      return write(publicUser(u));
    },
  },
  {
    method: 'PUT', path: /^\/users\/(\d+)$/, roles: ADMIN, handler: (req, m, role) => {
      const u = db.users.find(x => x.id === +m[1]) ?? fail(404, 'User not found.');
      if (u.id === 1 && (req.body.role !== 'Admin' || req.body.isActive === false)) fail(400, 'The main admin account cannot be demoted or disabled.');
      Object.assign(u, { name: req.body.name ?? u.name, role: req.body.role ?? u.role, isActive: req.body.isActive ?? u.isActive });
      log(role, 'updated user', u.name);
      return write(publicUser(u));
    },
  },
  {
    method: 'DELETE', path: /^\/users\/(\d+)$/, roles: ADMIN, handler: (_r, m, role) => {
      if (+m[1] === 1) fail(400, 'The main admin account cannot be deleted.');
      const u = db.users.find(x => x.id === +m[1]) ?? fail(404, 'User not found.');
      db.users = db.users.filter(x => x !== u); log(role, 'removed user', u.name);
      return write(null);
    },
  },

  // Customers
  {
    method: 'GET', path: /^\/customers$/, handler: req => {
      const s = req.params.get('search'), st = req.params.get('status');
      return paged(db.customers.filter(c => matches(c.company + c.contactName + c.email, s) && (!st || c.status === st)), req);
    },
  },
  { method: 'GET', path: /^\/customers\/(\d+)$/, handler: (_r, m) => db.customers.find(c => c.id === +m[1]) ?? fail(404, 'Customer not found.') },
  {
    method: 'POST', path: /^\/customers$/, roles: WRITE, handler: (req, _m, role) => {
      requireFields(req.body, ['company', 'contactName', 'email', 'plan', 'status']);
      const c: Customer = { ...req.body, id: Math.max(0, ...db.customers.map(x => x.id)) + 1, mrr: req.body.status === 'Active' ? (PLAN_PRICE[req.body.plan as Plan] ?? 0) : 0, createdAt: new Date().toISOString() };
      db.customers.unshift(c); log(role, 'created customer', c.company);
      return write(c);
    },
  },
  {
    method: 'PUT', path: /^\/customers\/(\d+)$/, roles: WRITE, handler: (req, m, role) => {
      requireFields(req.body, ['company', 'contactName', 'email', 'plan', 'status']);
      const c = db.customers.find(x => x.id === +m[1]) ?? fail(404, 'Customer not found.');
      Object.assign(c, req.body, { id: c.id, createdAt: c.createdAt });
      c.mrr = c.status === 'Active' ? PLAN_PRICE[c.plan] : 0;
      log(role, 'updated customer', c.company);
      return write(c);
    },
  },
  {
    method: 'DELETE', path: /^\/customers\/(\d+)$/, roles: ADMIN, handler: (_r, m, role) => {
      const c = db.customers.find(x => x.id === +m[1]) ?? fail(404, 'Customer not found.');
      db.customers = db.customers.filter(x => x !== c); log(role, 'deleted customer', c.company);
      return write(null);
    },
  },

  // Orders
  {
    method: 'GET', path: /^\/orders$/, handler: req => {
      const s = req.params.get('search'), st = req.params.get('status');
      return paged(db.orders.filter(o => matches(o.number + o.customerName, s) && (!st || o.status === st)), req);
    },
  },
  {
    method: 'PATCH', path: /^\/orders\/(\d+)\/status$/, roles: WRITE, handler: (req, m, role) => {
      const o: Order = db.orders.find(x => x.id === +m[1]) ?? fail(404, 'Order not found.');
      if (!['Paid', 'Pending', 'Failed', 'Refunded'].includes(req.body?.status)) fail(400, 'Invalid status.');
      o.status = req.body.status; log(role, `marked ${o.number} as`, o.status);
      return write(o);
    },
  },

  // "Ask your data" AI assistant (demo answers, same shapes as the API)
  { method: 'GET', path: /^\/ai\/status$/, handler: () => aiStatus() },
  {
    method: 'POST', path: /^\/ask$/, handler: req => {
      try { return ask(db, req.body?.question); }
      catch (e) { return e instanceof AiMockError ? fail(e.status, e.message) : fail(500, 'Unexpected server error.'); }
    },
  },

  // Demo only
  { method: 'POST', path: /^\/demo\/reset$/, roles: ADMIN, handler: () => { db = resetDb(); return null; } },
];

function roleFrom(req: HttpRequest<unknown>): Role | null {
  const h = req.headers.get('Authorization');
  if (!h?.startsWith('Bearer mock.')) return null;
  try {
    const p = JSON.parse(atob(h.slice('Bearer mock.'.length)));
    return new Date(p.exp).getTime() > Date.now() ? p.role : null;
  } catch { return null; }
}

export const mockApiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!environment.useMock || !req.url.startsWith(environment.apiUrl)) return next(req);
  const path = req.url.slice(environment.apiUrl.length).split('?')[0];
  const route = routes.find(r => r.method === req.method && r.path.test(path));

  let result: Observable<HttpResponse<unknown>>;
  try {
    if (!route) fail(404, 'Endpoint not found.');
    const role = roleFrom(req);
    if (!path.startsWith('/auth/') && !role) fail(401, 'Your session has expired. Please sign in again.');
    if (route!.roles && !route!.roles.includes(role!)) fail(403, 'You do not have permission to do this.');
    result = ok(route!.handler(req, path.match(route!.path)!, role));
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError(500, 'Unexpected server error.');
    result = throwError(() => new HttpErrorResponse({ status: err.status, error: { message: err.message }, url: req.url }));
  }
  // Simulate network latency so loading states are visible, as with a real API.
  return result.pipe(materialize(), delay(250 + Math.random() * 250), dematerialize());
};
