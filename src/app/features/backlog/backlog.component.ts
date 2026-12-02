import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EstadoPropuesta, Propuesta } from '../../core/models/propuesta.model';
import { PropuestaService } from '../../core/services/propuesta.service';
import { BadgeEstadoComponent } from '../../shared/components/badge-estado/badge-estado.component';
import { EstadoVacioComponent } from '../../shared/components/estado-vacio/estado-vacio.component';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

@Component({
  selector: 'app-backlog',
  imports: [
    FormsModule,
    RouterLink,
    DatePipe,
    DecimalPipe,
    BadgeEstadoComponent,
    EstadoVacioComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './backlog.component.html',
  styleUrl: './backlog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BacklogComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);

  readonly cargando = signal(true);
  readonly propuestas = signal<Propuesta[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(25);

  readonly busqueda = signal('');
  readonly estado = signal('');

  readonly estados: { valor: EstadoPropuesta; texto: string }[] = [
    { valor: 'nueva', texto: 'Nueva' },
    { valor: 'revisada', texto: 'Revisada' },
    { valor: 'en_progreso', texto: 'En progreso' },
    { valor: 'ejecutada', texto: 'Ejecutada' },
    { valor: 'cerrada', texto: 'Cerrada' }
  ];

  /** Indicadores del backlog (una sola linea de tarjetas). */
  readonly indicadores = computed(() => {
    const items = this.propuestas();
    const porEstado = (estado: EstadoPropuesta) => items.filter(p => p.estadoPropuesta === estado).length;
    const horas = items.reduce((total, p) => total + (p.horasMesTotal ?? 0), 0);

    return [
      { titulo: 'Propuestas', valor: items.length, icono: 'bi-clipboard-data', variante: 'primary' as const },
      { titulo: 'Pendientes', valor: porEstado('nueva'), icono: 'bi-inbox', variante: 'secondary' as const },
      { titulo: 'En progreso', valor: porEstado('en_progreso'), icono: 'bi-hourglass-split', variante: 'warning' as const },
      { titulo: 'Ejecutadas', valor: porEstado('ejecutada'), icono: 'bi-check2-circle', variante: 'success' as const },
      { titulo: 'Horas/mes', valor: horas, icono: 'bi-clock-history', variante: 'info' as const }
    ];
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);

    this.propuestaService
      .listar({
        alcance: 'backlog',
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

  protected cambiarPagina(pagina: number): void {
    const totalPaginas = Math.max(1, Math.ceil(this.total() / this.pageSize()));
    if (pagina < 1 || pagina > totalPaginas) return;
    this.page.set(pagina);
    this.cargar();
  }

  protected get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize()));
  }
}
