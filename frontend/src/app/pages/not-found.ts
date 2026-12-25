import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <div class="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p class="text-7xl font-bold text-brand-600">404</p>
        <h1 class="mt-4 text-2xl font-bold">Page not found</h1>
        <p class="muted mt-2">The page you're looking for doesn't exist or was moved.</p>
        <a routerLink="/dashboard" class="btn-primary mt-6">Back to dashboard</a>
      </div>
    </div>
  `,
})
export class NotFoundPage {}
