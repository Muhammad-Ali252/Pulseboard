import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { ActivityItem, AiStatus, AskResponse, Customer, DashboardSummary, ListQuery, MonthlyReportRow, Order, OrderStatus, Paged, User } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  private params(q: ListQuery = {}) {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
    return p;
  }

  dashboard() { return this.http.get<DashboardSummary>(`${this.base}/dashboard/summary`); }
  monthlyReport() { return this.http.get<MonthlyReportRow[]>(`${this.base}/reports/monthly`); }
  activity() { return this.http.get<ActivityItem[]>(`${this.base}/activity`); }

  users(q?: ListQuery) { return this.http.get<Paged<User>>(`${this.base}/users`, { params: this.params(q) }); }
  createUser(body: Pick<User, 'name' | 'email' | 'role'>) { return this.http.post<User>(`${this.base}/users`, body); }
  updateUser(id: number, body: Pick<User, 'name' | 'role' | 'isActive'>) { return this.http.put<User>(`${this.base}/users/${id}`, body); }
  deleteUser(id: number) { return this.http.delete<void>(`${this.base}/users/${id}`); }

  customers(q?: ListQuery) { return this.http.get<Paged<Customer>>(`${this.base}/customers`, { params: this.params(q) }); }
  createCustomer(body: Omit<Customer, 'id' | 'mrr' | 'createdAt'>) { return this.http.post<Customer>(`${this.base}/customers`, body); }
  updateCustomer(id: number, body: Omit<Customer, 'id' | 'mrr' | 'createdAt'>) { return this.http.put<Customer>(`${this.base}/customers/${id}`, body); }
  deleteCustomer(id: number) { return this.http.delete<void>(`${this.base}/customers/${id}`); }

  orders(q?: ListQuery) { return this.http.get<Paged<Order>>(`${this.base}/orders`, { params: this.params(q) }); }
  setOrderStatus(id: number, status: OrderStatus) { return this.http.patch<Order>(`${this.base}/orders/${id}/status`, { status }); }

  aiStatus() { return this.http.get<AiStatus>(`${this.base}/ai/status`); }
  ask(question: string) { return this.http.post<AskResponse>(`${this.base}/ask`, { question }); }

  resetDemo() { return this.http.post<void>(`${this.base}/demo/reset`, {}); }
}
