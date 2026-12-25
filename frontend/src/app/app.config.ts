import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor, sessionInterceptor } from './core/http.interceptors';
import { mockApiInterceptor } from './core/mock-api.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    // Order matters: the token is attached first, the mock backend (demo mode only) answers last.
    provideHttpClient(withInterceptors([authInterceptor, sessionInterceptor, mockApiInterceptor])),
  ],
};
