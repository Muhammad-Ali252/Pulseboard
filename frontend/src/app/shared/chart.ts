import { Component, ElementRef, OnDestroy, afterRenderEffect, inject, input, viewChild } from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { UiService } from '../core/ui.service';

Chart.register(...registerables);

/** Thin Chart.js wrapper: re-renders when the config or the theme changes. */
@Component({
  selector: 'app-chart',
  template: `<div class="relative h-full w-full"><canvas #c [attr.aria-label]="label()" role="img"></canvas></div>`,
  host: { class: 'block' },
})
export class ChartView implements OnDestroy {
  config = input.required<ChartConfiguration>();
  label = input('Chart');
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private ui = inject(UiService);
  private chart?: Chart;

  constructor() {
    afterRenderEffect(() => {
      const cfg = this.config();
      const dark = this.ui.dark();
      Chart.defaults.color = dark ? '#94a3b8' : '#64748b';
      Chart.defaults.borderColor = dark ? 'rgba(255,255,255,.06)' : 'rgba(15,23,42,.08)';
      Chart.defaults.font.family = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';
      Chart.defaults.plugins.tooltip.backgroundColor = dark ? 'rgba(14,16,25,.95)' : 'rgba(15,23,42,.92)';
      Chart.defaults.plugins.tooltip.borderColor = 'rgba(155,133,255,.35)';
      Chart.defaults.plugins.tooltip.borderWidth = 1;
      Chart.defaults.plugins.tooltip.padding = 10;
      Chart.defaults.plugins.tooltip.cornerRadius = 10;
      this.chart?.destroy();
      this.chart = new Chart(this.canvas().nativeElement, {
        ...cfg,
        options: { responsive: true, maintainAspectRatio: false, ...cfg.options },
      });
    });
  }

  ngOnDestroy() {
    this.chart?.destroy();
  }
}
