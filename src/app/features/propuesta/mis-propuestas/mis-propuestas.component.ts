import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EstadoPropuesta, Propuesta } from '../../../core/models/propuesta.model';
import { PropuestaService } from '../../../core/services/propuesta.service';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { OlaChipComponent } from '../../../shared/components/ola-chip/ola-chip.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { TarjetaEstadisticaComponent } from '../../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

@Component({
  selector: 'app-mis-propuestas',
  imports: [
    FormsModule,
    RouterLink,
    DatePipe,
    NgTemplateOutlet,
    DecimalPipe,
    BadgeEstadoComponent,
    OlaChipComponent,
    EstadoVacioComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './mis-propuestas.component.html',
  styleUrl: './mis-propuestas.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MisPropuestasComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);

  readonly cargando = signal(true);
  readonly propuestas = signal<Propuesta[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(10);

  readonly busqueda = signal('');
  readonly estado = signal<string>('');
  readonly soloAccionRequerida = signal(false);
  /** Agrupa las filas de la tabla por ola. */
  readonly agruparPorOla = signal(false);

  /** Indicadores del backlog personal (una sola linea de tarjetas). */
  readonly indicadores = computed(() => {
    const items = this.propuestas();
    const horasMes = items.reduce((total, p) => total + (p.horasMesTotal ?? 0), 0);

    return [
      { titulo: 'Propuestas', valor: items.length, icono: 'bi-clipboard-data', variante: 'primary' as const },
      {
        titulo: 'Pendientes',
        valor: items.filter(p => p.estadoPropuesta === 'nueva' || p.estadoPropuesta === 'revisada').length,
        icono: 'bi-inbox',
        variante: 'secondary' as const
      },
      {
        titulo: 'En progreso',
        valor: items.filter(p => p.estadoPropuesta === 'en_progreso').length,
        icono: 'bi-hourglass-split',
        variante: 'warning' as const
      },
      {
        titulo: 'Ejecutadas',
        valor: items.filter(p => p.estadoPropuesta === 'ejecutada').length,
        icono: 'bi-check2-circle',
        variante: 'success' as const
      },
      { titulo: 'Horas/mes', valor: horasMes, icono: 'bi-clock-history', variante: 'info' as const }
    ];
  });

  readonly estados: { valor: EstadoPropuesta; texto: string }[] = [
    { valor: 'nueva', texto: 'Nueva' },
    { valor: 'revisada', texto: 'Revisada' },
    { valor: 'en_progreso', texto: 'En progreso' },
    { valor: 'ejecutada', texto: 'Ejecutada' },
    { valor: 'cerrada', texto: 'Cerrada' }
  ];

  ngOnInit(): void {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);

    this.propuestaService
      .listar({
        alcance: 'mio',
        estado: this.estado() || null,
        busqueda: this.busqueda() || null,
        page: this.page(),
        pageSize: this.pageSize()
      })
      .subscribe({
        next: respuesta => {
          this.propuestas.set(respuesta.items);
          this.total.set(respuesta.total);
          this.cargando.set(false);
        },
        error: () => this.cargando.set(false)
      });
  }

  protected aplicarFiltros(): void {
    this.page.set(1);
    this.cargar();
  }

  protected limpiarFiltros(): void {
    this.busqueda.set('');
    this.estado.set('');
    this.soloAccionRequerida.set(false);
    this.aplicarFiltros();
  }

  protected cambiarPagina(pagina: number): void {
    const totalPaginas = Math.max(1, Math.ceil(this.total() / this.pageSize()));
    if (pagina < 1 || pagina > totalPaginas) return;
    this.page.set(pagina);
    this.cargar();
  }

  protected get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize()));
  }

  protected get visibles(): Propuesta[] {
    if (!this.soloAccionRequerida()) return this.propuestas();
    return this.propuestas().filter(p => !!p.accionATomar && p.estadoPropuesta === 'en_progreso');
  }

  /** Filas agrupadas por ola (cuando el usuario activa la agrupación). */
  readonly gruposPorOla = computed(() => {
    const items = this.visibles;

    if (!this.agruparPorOla()) {
      return [];
    }

    const mapa = new Map<number | null, { id: number | null; nombre: string; propuestas: Propuesta[] }>();

    for (const propuesta of items) {
      const clave = propuesta.olaId ?? null;
      const existente = mapa.get(clave);

      if (existente) {
        existente.propuestas.push(propuesta);
      } else {
        mapa.set(clave, {
          id: clave,
          nombre: propuesta.olaNombre ?? 'Sin ola asignada',
          propuestas: [propuesta]
        });
      }
    }

    return Array.from(mapa.values());
  });
}
