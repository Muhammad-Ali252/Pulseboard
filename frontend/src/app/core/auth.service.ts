import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { LoginResponse, Role } from './models';

const KEY = 'pulseboard.session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private session = signal<LoginResponse | null>(this.restore());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isLoggedIn = computed(() => !!this.session());
  readonly canWrite = computed(() => this.hasRole('Admin', 'Manager'));
  readonly isAdmin = computed(() => this.hasRole('Admin'));

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${environment.apiUrl}/auth/login`, { email, password }).pipe(
      tap(res => {
        this.session.set(res);
        try { localStorage.setItem(KEY, JSON.stringify(res)); } catch { /* ignore */ }
      }),
    );
  }

  logout(redirect = true) {
    this.session.set(null);
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    if (redirect) this.router.navigate(['/login']);
  }

  hasRole(...roles: Role[]) {
    const r = this.session()?.user.role;
    return !!r && roles.includes(r);
  }

  private restore(): LoginResponse | null {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LoginResponse | null;
      return s && new Date(s.expiresAt).getTime() > Date.now() ? s : null;
    } catch {
      return null;
    }
  }
}
