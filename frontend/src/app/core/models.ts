export type Role = 'Admin' | 'Manager' | 'Viewer';
export type Plan = 'Starter' | 'Pro' | 'Business' | 'Enterprise';
export type CustomerStatus = 'Active' | 'Trial' | 'Churned';
export type OrderStatus = 'Paid' | 'Pending' | 'Failed' | 'Refunded';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Customer {
  id: number;
  company: string;
  contactName: string;
  email: string;
  country: string;
  plan: Plan;
  status: CustomerStatus;
  mrr: number;
  createdAt: string;
}

export interface Order {
  id: number;
  number: string;
  customerId: number;
  customerName: string;
  plan: Plan;
  amount: number;
  status: OrderStatus;
  createdAt: string;
}

export interface ActivityItem {
  id: number;
  userName: string;
  action: string;
  target: string;
  createdAt: string;
}

export interface Kpi {
  value: number;
  change: number; // percent vs previous period
}

export interface DashboardSummary {
  revenue: Kpi;
  activeSubscriptions: Kpi;
  newCustomers: Kpi;
  churnRate: Kpi;
  revenueByMonth: { month: string; revenue: number }[];
  planBreakdown: { plan: Plan; count: number }[];
  recentOrders: Order[];
  recentActivity: ActivityItem[];
}

export interface MonthlyReportRow {
  month: string;
  revenue: number;
  orders: number;
  newCustomers: number;
  refunds: number;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: Pick<User, 'id' | 'name' | 'email' | 'role'>;
}

export interface ListQuery {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export const PLANS: Plan[] = ['Starter', 'Pro', 'Business', 'Enterprise'];
export const PLAN_PRICE: Record<Plan, number> = { Starter: 19, Pro: 49, Business: 129, Enterprise: 399 };

// ---- "Ask your data" AI assistant ----
export type AiMode = 'claude' | 'demo';

export interface ChartSpec {
  type: 'line' | 'bar';
  title: string;
  labels: string[];
  values: number[];
  unit: 'usd' | 'count';
}

export interface ToolCall {
  name: string;
  summary: string;
}

export interface AskResponse {
  answer: string;
  chart: ChartSpec | null;
  toolCalls: ToolCall[];
  mode: AiMode;
  remainingToday: number;
}

export interface AiStatus {
  mode: AiMode;
  remainingToday: number;
  dailyLimit: number;
  maxQuestionLength: number;
}
