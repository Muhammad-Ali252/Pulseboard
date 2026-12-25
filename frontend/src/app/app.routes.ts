import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards';

export const routes: Routes = [
  { path: 'login', canActivate: [guestGuard], title: 'Sign in · Pulseboard', loadComponent: () => import('./pages/login').then(m => m.LoginPage) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell').then(m => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard · Pulseboard', loadComponent: () => import('./pages/dashboard').then(m => m.DashboardPage) },
      { path: 'customers', title: 'Customers · Pulseboard', loadComponent: () => import('./pages/customers').then(m => m.CustomersPage) },
      { path: 'orders', title: 'Orders · Pulseboard', loadComponent: () => import('./pages/orders').then(m => m.OrdersPage) },
      { path: 'reports', title: 'Reports · Pulseboard', loadComponent: () => import('./pages/reports').then(m => m.ReportsPage) },
      { path: 'users', title: 'Team · Pulseboard', canActivate: [roleGuard('Admin')], loadComponent: () => import('./pages/users').then(m => m.UsersPage) },
      { path: 'settings', title: 'Settings · Pulseboard', loadComponent: () => import('./pages/settings').then(m => m.SettingsPage) },
    ],
  },
  { path: '**', title: 'Not found · Pulseboard', loadComponent: () => import('./pages/not-found').then(m => m.NotFoundPage) },
];
