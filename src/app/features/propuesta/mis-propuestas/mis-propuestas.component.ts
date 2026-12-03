import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Propuesta } from '../../../core/models/propuesta.model';
import { PropuestaService } from '../../../core/services/propuesta.service';
import { TablaPropuestasService } from '../../../core/services/tabla-propuestas.service';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { ColumnaTablaComponent, DireccionOrden, OpcionFiltro } from '../../../shared/components/columna-tabla/columna-tabla.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { OlaChipComponent } from '../../../shared/components/ola-chip/ola-chip.component';
import { TarjetaEstadisticaComponent } from '../../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

@Component({
  selector: 'app-mis-propuestas',
  providers: [TablaPropuestasService],
  imports: [
    FormsModule,
    RouterLink,
    DatePipe,
    NgTemplateOutlet,
    DecimalPipe,
    BadgeValorComponent,
    ColumnaTablaComponent,
    EstadoVacioComponent,
    OlaChipComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './mis-propuestas.component.html',
  styleUrl: './mis-propuestas.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MisPropuestasComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);
  private readonly tabla = inject(TablaPropuestasService);
  private temporizadorBusqueda: ReturnType<typeof setTimeout> | null = null;

  readonly cargando = signal(true);
  readonly propuestas = signal<Propuesta[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(10);

  /** Texto del buscador (se aplica con retardo). */
  readonly busquedaTabla = signal('');
  /** Agrupa las filas de la tabla por ola. */
  readonly agruparPorOla = signal(false);

  protected readonly orden = this.tabla.orden;
  protected readonly direccion = this.tabla.direccion;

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

  // ---------------------------------------------------------------- Filtros por columna

  protected readonly opcionesEstado = computed<OpcionFiltro[]>(() =>
    this.tabla.estados().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `estado-${item.valor}`,
      clave: 'estado'
    }))
  );

  protected readonly opcionesOla = computed<OpcionFiltro[]>(() =>
    this.tabla.olas().map(ola => ({
      valor: ola.idOla,
      label: ola.nombre,
      clave: 'olaId'
    }))
  );

  protected readonly opcionesCamino = computed<OpcionFiltro[]>(() =>
    this.tabla.caminos().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `camino-${item.valor}`,
      clave: 'caminoDecidido'
    }))
  );

  protected readonly estadoFiltro = computed(() => this.tabla.estado() || null);
  protected readonly caminoFiltro = computed(() => this.tabla.caminoDecidido() || null);
  protected readonly olaFiltro = computed(() => this.tabla.olaId());
  protected readonly rangoHoras = computed(() => ({
    min: this.tabla.horasMesMin(),
    max: this.tabla.horasMesMax()
  }));
  protected readonly rangoFechas = computed(() => ({
    desde: this.tabla.desde(),
    hasta: this.tabla.hasta()
  }));

  ngOnInit(): void {
    this.tabla.cargarCatalogos();
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);

    const filtro = this.tabla.construirFiltro('mio', this.page(), this.pageSize());

    this.propuestaService.listar(filtro).subscribe({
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

  protected ordenar(evento: { columna: string; direccion: DireccionOrden }): void {
    this.tabla.aplicarOrden(evento.columna, evento.direccion);
    this.aplicarFiltros();
  }

  protected filtrar(evento: { clave: string; valor: string | number | boolean | null }): void {
    this.tabla.aplicarFiltro(evento.clave, evento.valor);
    this.aplicarFiltros();
  }

  protected aplicarRangoHoras(rango: { min: number | null; max: number | null }): void {
    this.tabla.aplicarRangoHoras(rango);
    this.aplicarFiltros();
  }

  protected aplicarRangoFechas(rango: { desde: string; hasta: string }): void {
    this.tabla.aplicarRangoFechas(rango);
    this.aplicarFiltros();
  }

  protected buscar(texto: string): void {
    this.busquedaTabla.set(texto);

    if (this.temporizadorBusqueda) {
      clearTimeout(this.temporizadorBusqueda);
    }

    this.temporizadorBusqueda = setTimeout(() => {
      this.tabla.busqueda.set(texto.trim());
      this.aplicarFiltros();
    }, 350);
  }

  protected limpiarBusqueda(): void {
    if (this.temporizadorBusqueda) {
      clearTimeout(this.temporizadorBusqueda);
      this.temporizadorBusqueda = null;
    }

    this.busquedaTabla.set('');
    this.tabla.busqueda.set('');
    this.aplicarFiltros();
  }

  protected limpiarFiltros(): void {
    this.tabla.limpiarTodo();
    this.busquedaTabla.set('');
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
    return this.propuestas();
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
