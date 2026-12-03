import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  viewChild
} from '@angular/core';
import {
  Chart,
  ChartConfiguration,
  ChartType,
  TooltipItem,
  registerables
} from 'chart.js';

Chart.register(...registerables);

/**
 * Envoltorio de grafica de Chart.js.
 *
 * Recibe la configuracion de la grafica y la redibuja cuando cambian los datos.
 * Los colores siguen la paleta institucional (azul oscuro + amarillo).
 */
@Component({
  selector: 'app-grafica',
  template: `<div class="grafica-contenedor">
    <canvas #lienzo [attr.aria-label]="etiquetaAccesible()" role="img"></canvas>
  </div>`,
  styleUrl: './grafica.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GraficaComponent implements AfterViewInit, OnDestroy {
  /** Configuración de la grafica (tipo, datos y opciones). */
  readonly configuracion = input.required<ChartConfiguration>();

  /** Texto alternativo del canvas (accesibilidad). */
  readonly etiquetaAccesible = input<string>('Gráfica de la analítica');

  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');

  private grafica: Chart | null = null;
  private lista = false;

  constructor() {
    // Cuando cambian los datos, la grafica se vuelve a pintar.
    effect(() => {
      const configuracion = this.configuracion();
      const listo = this.lista;

      if (!listo || !this.grafica) {
        return;
      }

      this.grafica.data = configuracion.data;
      this.grafica.options = configuracion.options ?? {};
      this.grafica.update();
    });
  }

  ngAfterViewInit(): void {
    const configuracion = this.configuracion();

    this.grafica = new Chart(this.lienzo().nativeElement, {
      ...configuracion,
      options: {
        ...(configuracion.options ?? {}),
        responsive: true,
        maintainAspectRatio: false
      }
    });

    this.lista = true;
  }

  ngOnDestroy(): void {
    this.grafica?.destroy();
    this.grafica = null;
  }
}

/** Paleta institucional de la brigada (azul oscuro + amarillo). */
export const PALETA_BRIGADA = [
  '#0b2545',
  '#ffc300',
  '#1b4b8f',
  '#2a9d8f',
  '#e76f51',
  '#8d99ae',
  '#457b9d',
  '#6d597a'
];

/** Colores con contraste suficiente sobre fondo claro u oscuro. */
export const COLORES_ESTADO: Record<string, string> = {
  nueva: '#457b9d',
  revisada: '#1b4b8f',
  en_progreso: '#ffc300',
  ejecutada: '#2a9d8f',
  cerrada: '#8d99ae'
};

/**
 * Construye las opciones comunes de las graficas: leyenda, ejes y tooltips.
 */
export function opcionesComunes(etiquetaAxeX: string, etiquetaAxeY: string): Record<string, unknown> {
  return {
    plugins: {
      legend: {
        position: 'bottom',
        labels: { boxWidth: 12, font: { size: 11 } }
      },
      tooltip: {
        callbacks: {
          label: (item: TooltipItem<'bar' | 'line' | 'pie'>) => {
            const etiqueta = item.label ?? '';
            const valor = item.parsed.y ?? item.parsed;
            return `${etiqueta}: ${valor}`;
          }
        }
      }
    },
    scales: {
      x: {
        title: { display: true, text: etiquetaAxeX, font: { size: 11 } },
        grid: { display: false }
      },
      y: {
        title: { display: true, text: etiquetaAxeY, font: { size: 11 } },
        beginAtZero: true
      }
    }
  };
}

/** Etiquetas de los estados de la propuesta (para las graficas). */
export const ETIQUETAS_ESTADO: Record<string, string> = {
  nueva: 'Nueva',
  revisada: 'Revisada',
  en_progreso: 'En progreso',
  ejecutada: 'Ejecutada',
  cerrada: 'Cerrada'
};
