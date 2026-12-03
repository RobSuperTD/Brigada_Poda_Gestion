import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';

import { Propuesta, ResumenPropuestas } from '../../core/models/propuesta.model';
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
  readonly resumen = signal<ResumenPropuestas | null>(null);
  readonly alcance = signal<'mio' | 'backlog'>('mio');

  readonly indicadores = computed(() => {
    const resumen = this.resumen();
    const items = this.propuestas();

    return [
      { titulo: 'Propuestas', valor: resumen?.total ?? items.length, icono: 'bi-clipboard-data', variante: 'primary' as const },
      { titulo: 'Horas/mes', valor: resumen?.horasMesTotal ?? 0, icono: 'bi-clock-history', variante: 'info' as const },
      { titulo: 'Horas/año', valor: resumen?.horasAnoTotal ?? 0, icono: 'bi-calendar3', variante: 'secondary' as const },
      {
        titulo: 'Sin clasificar',
        valor: resumen?.sinClasificar ?? 0,
        icono: 'bi-inbox',
        variante: 'warning' as const
      },
      {
        titulo: 'Por aprobar',
        valor: resumen?.requierenAprobacion ?? 0,
        icono: 'bi-hourglass-split',
        variante: 'warning' as const
      },
      {
        titulo: '% macroproyecto',
        valor: resumen?.porcentajeMacroproyecto ?? 0,
        icono: 'bi-diagram-3',
        variante: 'secondary' as const
      }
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

    const filtro = { alcance: this.alcance(), page: 1, pageSize: 500 };

    this.propuestaService.listar(filtro).subscribe({
      next: respuesta => {
        this.propuestas.set(respuesta.items);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false)
    });

    this.propuestaService.resumen(filtro).subscribe({
      next: resumen => this.resumen.set(resumen),
      error: () => this.resumen.set(null)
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
