import { Injectable, effect, signal } from '@angular/core';

export interface Toast { id: number; text: string; kind: 'success' | 'error' }

@Injectable({ providedIn: 'root' })
export class UiService {
  readonly toasts = signal<Toast[]>([]);
  readonly dark = signal<boolean>(this.initialDark());

  constructor() {
    effect(() => {
      const d = this.dark();
      document.documentElement.classList.toggle('dark', d);
      try { localStorage.setItem('pulseboard.theme', d ? 'dark' : 'light'); } catch { /* ignore */ }
    });
  }

  toast(text: string, kind: Toast['kind'] = 'success') {
    const id = Date.now() + Math.random();
    this.toasts.update(t => [...t, { id, text, kind }]);
    setTimeout(() => this.dismiss(id), 3500);
  }

  dismiss(id: number) {
    this.toasts.update(t => t.filter(x => x.id !== id));
  }

  private initialDark() {
    try {
      const saved = localStorage.getItem('pulseboard.theme');
      if (saved) return saved === 'dark';
    } catch { /* ignore */ }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }
}
