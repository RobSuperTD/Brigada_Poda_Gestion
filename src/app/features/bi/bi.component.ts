import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';

import { Propuesta } from '../../core/models/propuesta.model';
import { PropuestaService } from '../../core/services/propuesta.service';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

interface BarraGrafica {
  etiqueta: string;
  valor: number;
  porcentaje: number;
}

@Component({
  selector: 'app-bi',
  imports: [DecimalPipe, TarjetaEstadisticaComponent],
  templateUrl: './bi.component.html',
  styleUrl: './bi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BiComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);

  readonly cargando = signal(true);
  readonly propuestas = signal<Propuesta[]>([]);
  readonly alcance = signal<'mio' | 'backlog'>('mio');

  readonly indicadores = computed(() => {
    const items = this.propuestas();
    const horasMes = items.reduce((total, p) => total + (p.horasMesTotal ?? 0), 0);
    const horasAnio = items.reduce((total, p) => total + (p.horasAnoTotal ?? 0), 0);
    const promedio = items.length ? horasMes / items.length : 0;
    const conAccion = items.filter(p => !!p.accionATomar).length;

    return [
      { titulo: 'Propuestas', valor: items.length, icono: 'bi-clipboard-data', variante: 'primary' as const },
      { titulo: 'Horas/mes', valor: horasMes, icono: 'bi-clock-history', variante: 'info' as const },
      { titulo: 'Horas/año', valor: horasAnio, icono: 'bi-calendar3', variante: 'secondary' as const },
      { titulo: 'Promedio por propuesta', valor: promedio, icono: 'bi-graph-up', variante: 'secondary' as const },
      { titulo: 'Con acción requerida', valor: conAccion, icono: 'bi-list-task', variante: 'warning' as const }
    ];
  });

  readonly porEstado = computed(() => this.distribuir('estadoPropuesta'));
  readonly porCamino = computed(() => this.distribuir('caminoDecidido', 'caminoSugerido'));
  readonly porFrecuencia = computed(() => this.distribuir('frecuencia'));

  async ngOnInit(): Promise<void> {
    this.cargar();
  }

  protected cambiarAlcance(alcance: 'mio' | 'backlog'): void {
    this.alcance.set(alcance);
    this.cargar();
  }

  private cargar(): void {
    this.cargando.set(true);

    this.propuestaService
      .listar({ alcance: this.alcance(), page: 1, pageSize: 500 })
      .subscribe({
        next: respuesta => {
          this.propuestas.set(respuesta.items);
          this.cargando.set(false);
        },
        error: () => this.cargando.set(false)
      });
  }

  private distribuir(campo: keyof Propuesta, campoAlterno?: keyof Propuesta): BarraGrafica[] {
    const items = this.propuestas();
    const conteo = new Map<string, number>();

    for (const item of items) {
      const valor = String(item[campo] ?? '') || String(campoAlterno ? item[campoAlterno] ?? '' : '');
      if (!valor) continue;
      conteo.set(valor, (conteo.get(valor) ?? 0) + 1);
    }

    const total = [...conteo.values()].reduce((suma, valor) => suma + valor, 0);

    return [...conteo.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([etiqueta, valor]) => ({
        etiqueta: etiqueta.replace(/_/g, ' '),
        valor,
        porcentaje: total ? Math.round((valor / total) * 100) : 0
      }));
  }
}
