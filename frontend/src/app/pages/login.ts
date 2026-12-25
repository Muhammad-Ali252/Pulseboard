import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/http.interceptors';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  template: `
    <div class="grid min-h-dvh lg:grid-cols-2">
      <!-- Brand panel -->
      <section class="relative hidden overflow-hidden bg-ink-900 p-12 text-white lg:flex lg:flex-col lg:gap-24">
        <div class="flex items-center gap-2.5 text-lg font-bold"><img src="favicon.svg" alt="" width="32" height="32"> Pulseboard</div>
        <div class="relative z-10 max-w-md">
          <h1 class="text-4xl leading-tight font-bold">Every number your SaaS runs on, in one place.</h1>
          <p class="mt-4 text-slate-400">Revenue, subscriptions, customers and your team, with role-based access built in.</p>
          <p class="mt-6 text-sm text-slate-500">Angular · ASP.NET Core · SQL Server</p>
        </div>
        <!-- decorative chart -->
        <svg class="absolute right-0 bottom-0 w-[90%] opacity-90" viewBox="0 0 600 260" aria-hidden="true">
          <defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1f7aff" stop-opacity=".55"/><stop offset="1" stop-color="#1f7aff" stop-opacity="0"/></linearGradient></defs>
          <path d="M0 220 C80 200 120 150 190 160 S300 90 360 110 S480 40 600 30 V260 H0Z" fill="url(#g)"/>
          <path d="M0 220 C80 200 120 150 190 160 S300 90 360 110 S480 40 600 30" fill="none" stroke="#4d9bff" stroke-width="4"/>
        </svg>
      </section>

      <!-- Form -->
      <section class="flex items-center justify-center p-6 sm:p-10">
        <div class="w-full max-w-sm">
          <div class="mb-8 flex items-center gap-2.5 text-lg font-bold lg:hidden"><img src="favicon.svg" alt="" width="30" height="30"> Pulseboard</div>
          <h2 class="text-2xl font-bold">Sign in</h2>
          <p class="muted mt-1 text-sm">Welcome back. Enter your details to continue.</p>

          <form class="mt-8 space-y-4" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div>
              <label class="label" for="email">Email</label>
              <input id="email" class="input" type="email" autocomplete="username" formControlName="email">
              @if (form.controls.email.touched && form.controls.email.invalid) { <p class="mt-1 text-sm text-rose-600">Enter a valid email address.</p> }
            </div>
            <div>
              <label class="label" for="password">Password</label>
              <input id="password" class="input" type="password" autocomplete="current-password" formControlName="password">
              @if (form.controls.password.touched && form.controls.password.invalid) { <p class="mt-1 text-sm text-rose-600">Password is required.</p> }
            </div>
            @if (error()) { <p class="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" role="alert">{{ error() }}</p> }
            <button class="btn-primary h-11 w-full" [disabled]="loading()">{{ loading() ? 'Signing in…' : 'Sign in' }}</button>
          </form>

          @if (demo) {
            <div class="mt-8 rounded-2xl border border-dashed border-slate-300 p-4 dark:border-white/15">
              <p class="text-sm font-semibold">Demo accounts</p>
              <p class="muted mt-0.5 text-xs">One click fills the form. Each role sees different things.</p>
              <div class="mt-3 grid grid-cols-3 gap-2">
                @for (a of accounts; track a.role) {
                  <button type="button" class="btn-ghost !px-2" (click)="fill(a.email, a.password)">{{ a.role }}</button>
                }
              </div>
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  protected demo = environment.useMock;
  protected loading = signal(false);
  protected error = signal('');
  protected accounts = [
    { role: 'Admin', email: 'admin@pulseboard.dev', password: 'Admin@123' },
    { role: 'Manager', email: 'manager@pulseboard.dev', password: 'Manager@123' },
    { role: 'Viewer', email: 'viewer@pulseboard.dev', password: 'Viewer@123' },
  ];
  protected form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  fill(email: string, password: string) {
    this.form.setValue({ email, password });
    this.error.set('');
  }

  submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set('');
    const { email, password } = this.form.getRawValue();
    this.auth.login(email, password).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: e => { this.error.set(errorMessage(e)); this.loading.set(false); },
    });
  }
}
