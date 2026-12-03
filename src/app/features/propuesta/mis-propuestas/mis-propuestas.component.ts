import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Propuesta } from '../../../core/models/propuesta.model';
import { PropuestaService } from '../../../core/services/propuesta.service';
import { TablaPropuestasService } from '../../../core/services/tabla-propuestas.service';
import { CampoAgrupacion, ETIQUETAS_AGRUPACION, agruparFilas } from '../../../core/utils/agrupacion-tabla.util';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { ColumnaTablaComponent, DireccionOrden, OpcionFiltro } from '../../../shared/components/columna-tabla/columna-tabla.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { OlaChipComponent } from '../../../shared/components/ola-chip/ola-chip.component';
import { TarjetaEstadisticaComponent } from '../../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

/**
 * Bandeja del colaborador (ÉPICA C): las propuestas radicadas por la persona, con filtros
 * por columna, orden del servidor, agrupación y búsqueda con retardo.
 */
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
    LoaderComponent,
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
  readonly pageSize = signal(15);

  /** Texto del buscador (se aplica con retardo). */
  readonly busquedaTabla = signal('');

  protected readonly orden = this.tabla.orden;
  protected readonly direccion = this.tabla.direccion;

  /** Campos por los que se pueden agrupar las filas. */
  protected readonly camposAgrupacion: CampoAgrupacion[] = [
    'ola',
    'estado',
    'caminosugerido',
    'caminodecidido'
  ];

  /** Etiquetas legibles de los campos de agrupación. */
  protected readonly etiquetasAgrupacion = ETIQUETAS_AGRUPACION;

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

  /** Opciones del filtro de la columna «Estado» (filtro múltiple). */
  protected readonly opcionesEstado = computed<OpcionFiltro[]>(() =>
    this.tabla.estados().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `estado-${item.valor}`,
      clave: 'estado'
    }))
  );

  /** Opciones del filtro de la columna «Ola» (filtro múltiple). */
  protected readonly opcionesOla = computed<OpcionFiltro[]>(() =>
    this.tabla.olas().map(ola => ({
      valor: ola.idOla,
      label: ola.nombre,
      clave: 'olaId'
    }))
  );

  /** Opciones del filtro de la columna «Camino sugerido» (filtro múltiple). */
  protected readonly opcionesCaminoSugerido = computed<OpcionFiltro[]>(() =>
    this.tabla.caminos().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `camino-${item.valor}`,
      clave: 'caminoSugerido'
    }))
  );

  /** Opciones del filtro de la columna «Camino decidido» (filtro múltiple). */
  protected readonly opcionesCaminoDecidido = computed<OpcionFiltro[]>(() =>
    this.tabla.caminos().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `camino-${item.valor}`,
      clave: 'caminoDecidido'
    }))
  );

  protected readonly estadoFiltro = computed(() => this.tabla.estadosSel());
  protected readonly caminoSugeridoFiltro = computed(() => this.tabla.caminosSugeridosSel());
  protected readonly caminoDecididoFiltro = computed(() => this.tabla.caminosDecididosSel());
  protected readonly olaFiltro = computed(() => this.tabla.olasSel());
  protected readonly rangoHoras = computed(() => ({
    min: this.tabla.horasMesMin(),
    max: this.tabla.horasMesMax()
  }));
  protected readonly rangoFechas = computed(() => ({
    desde: this.tabla.desde(),
    hasta: this.tabla.hasta()
  }));

  /** Campo de agrupación elegido. */
  protected readonly agruparPor = this.tabla.agruparPor;

  /** Filas agrupadas por el campo elegido (sobre la página actual). */
  protected readonly grupos = computed(() =>
    agruparFilas(this.propuestas(), this.tabla.agruparPor() as CampoAgrupacion | '')
  );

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

  /** Cambia el campo por el que se agrupan las filas. */
  protected cambiarAgrupacion(campo: string): void {
    this.tabla.agruparPor.set(campo as CampoAgrupacion | '');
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
}
