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
    <div class="relative grid min-h-dvh overflow-hidden bg-ink-950 text-slate-100 lg:grid-cols-[1.1fr_1fr]">
      <!-- background -->
      <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_500px_at_20%_10%,rgba(124,92,255,.28),transparent_60%),radial-gradient(600px_400px_at_90%_100%,rgba(56,189,248,.12),transparent_60%)]"></div>
      <div class="pointer-events-none absolute inset-0 opacity-[.35] [background-image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_30%_30%,#000_20%,transparent_70%)]"></div>

      <!-- Brand panel -->
      <section class="relative hidden flex-col justify-between p-12 lg:flex">
        <div class="flex items-center gap-2.5 text-lg font-bold"><img src="favicon.svg" alt="" width="32" height="32" class="rounded-[9px] shadow-[0_0_28px_rgba(124,92,255,.6)]"> Pulseboard</div>
        <div class="max-w-lg">
          <p class="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.04] px-3 py-1 text-xs font-medium text-slate-300"><span class="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"></span> Real-time SaaS analytics</p>
          <h1 class="mt-5 text-5xl leading-[1.05] font-bold tracking-tight">Every number your SaaS runs on, <span class="gradient-text">in one place.</span></h1>
          <p class="mt-5 text-lg text-slate-400">Revenue, subscriptions, customers and your team, with role-based access built in.</p>
        </div>

        <!-- floating preview -->
        <div class="relative h-64">
          <div class="absolute bottom-6 left-0 w-[78%] rounded-2xl border border-white/10 bg-white/[.04] p-5 shadow-2xl backdrop-blur-xl">
            <div class="flex items-center justify-between text-sm"><span class="text-slate-400">Monthly revenue</span><span class="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-xs font-semibold text-emerald-400">+18.4%</span></div>
            <p class="mt-1 text-3xl font-bold">$48,920</p>
            <svg class="mt-3 h-20 w-full" viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7c5cff" stop-opacity=".45"/><stop offset="1" stop-color="#7c5cff" stop-opacity="0"/></linearGradient></defs>
              <path d="M0 70 C40 64 70 50 110 54 S180 30 220 36 S300 12 340 16 S380 6 400 4 V80 H0Z" fill="url(#lg)"/>
              <path d="M0 70 C40 64 70 50 110 54 S180 30 220 36 S300 12 340 16 S380 6 400 4" fill="none" stroke="#9b85ff" stroke-width="2.5"/>
            </svg>
          </div>
          <div class="absolute top-0 right-4 w-52 rounded-2xl border border-white/10 bg-white/[.05] p-4 shadow-2xl backdrop-blur-xl">
            <p class="text-xs text-slate-400">Active subscriptions</p>
            <p class="mt-1 text-2xl font-bold">1,284</p>
            <div class="mt-3 flex h-1.5 overflow-hidden rounded-full bg-white/10"><span class="w-[46%] bg-brand-500"></span><span class="w-[30%] bg-sky-400"></span><span class="w-[24%] bg-emerald-400"></span></div>
          </div>
        </div>
        <p class="text-sm text-slate-500">Angular · ASP.NET Core · SQL Server</p>
      </section>

      <!-- Form -->
      <section class="relative flex items-center justify-center p-5 sm:p-10">
        <div class="w-full max-w-[400px] rounded-3xl border border-white/10 bg-white/[.04] p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,.9)] backdrop-blur-2xl sm:p-8">
          <div class="mb-8 flex items-center gap-2.5 text-lg font-bold lg:hidden"><img src="favicon.svg" alt="" width="30" height="30" class="rounded-[9px]"> Pulseboard</div>
          <h2 class="text-2xl font-bold tracking-tight">Welcome back</h2>
          <p class="mt-1 text-sm text-slate-400">Sign in to your workspace to continue.</p>

          <form class="mt-7 space-y-4" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div>
              <label class="label !text-slate-300" for="email">Email</label>
              <input id="email" class="input !border-white/10 !bg-white/[.04] !text-white" type="email" autocomplete="username" formControlName="email" placeholder="you@company.com">
              @if (form.controls.email.touched && form.controls.email.invalid) { <p class="mt-1 text-sm text-rose-400">Enter a valid email address.</p> }
            </div>
            <div>
              <label class="label !text-slate-300" for="password">Password</label>
              <input id="password" class="input !border-white/10 !bg-white/[.04] !text-white" type="password" autocomplete="current-password" formControlName="password" placeholder="••••••••">
              @if (form.controls.password.touched && form.controls.password.invalid) { <p class="mt-1 text-sm text-rose-400">Password is required.</p> }
            </div>
            @if (error()) { <p class="rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm text-rose-300" role="alert">{{ error() }}</p> }
            <button class="btn-primary h-12 w-full text-[15px]" [disabled]="loading()">{{ loading() ? 'Signing in…' : 'Sign in' }}</button>
          </form>

          @if (demo) {
            <div class="mt-7 border-t border-white/10 pt-6">
              <p class="text-sm font-semibold">Try a demo account</p>
              <p class="mt-0.5 text-xs text-slate-400">One click fills the form. Each role sees different things.</p>
              <div class="mt-3 grid grid-cols-3 gap-2">
                @for (a of accounts; track a.role) {
                  <button type="button" class="btn !min-h-11 border border-white/10 bg-white/[.04] !px-2 text-slate-200 hover:border-brand-400/50 hover:bg-brand-500/10" (click)="fill(a.email, a.password)">{{ a.role }}</button>
                }
              </div>
            </div>
          }
        </div>
      </section>
    </div>
  `,})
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
