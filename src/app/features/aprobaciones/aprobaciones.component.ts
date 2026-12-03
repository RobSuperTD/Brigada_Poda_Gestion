import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import { PropuestaJefe, SolicitudAprobacionPendiente } from '../../core/models/propuesta.model';
import { PropuestaService } from '../../core/services/propuesta.service';
import { TablaPropuestasService } from '../../core/services/tabla-propuestas.service';
import { CampoAgrupacion, ETIQUETAS_AGRUPACION, agruparFilas } from '../../core/utils/agrupacion-tabla.util';
import { extraerErrorApi } from '../../core/utils/error-api.util';
import { BadgeValorComponent } from '../../shared/components/badge-valor/badge-valor.component';
import { ColumnaTablaComponent, DireccionOrden, OpcionFiltro } from '../../shared/components/columna-tabla/columna-tabla.component';
import { EstadoVacioComponent } from '../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../shared/components/loader/loader.component';
import { OlaChipComponent } from '../../shared/components/ola-chip/ola-chip.component';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

/**
 * Aprobaciones del jefe inmediato (ÉPICA E): backlog **anónimo** de su equipo, con la decisión
 * (aprobar / rechazar) y justificación obligatoria.
 */
@Component({
  selector: 'app-aprobaciones',
  providers: [TablaPropuestasService],
  imports: [
    FormsModule,
    DatePipe,
    DecimalPipe,
    NgTemplateOutlet,
    RouterLink,
    BadgeValorComponent,
    ColumnaTablaComponent,
    EstadoVacioComponent,
    LoaderComponent,
    OlaChipComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './aprobaciones.component.html',
  styleUrl: './aprobaciones.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AprobacionesComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);
  private readonly tabla = inject(TablaPropuestasService);
  private temporizadorBusqueda: ReturnType<typeof setTimeout> | null = null;

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly pageSize = signal(15);
  protected readonly total = signal(0);

  /** Propuestas del equipo (anonimizadas). */
  readonly equipo = signal<PropuestaJefe[]>([]);
  /** Solicitudes de aprobación abiertas dirigidas a este jefe. */
  readonly pendientes = signal<SolicitudAprobacionPendiente[]>([]);

  /** Texto del buscador (se aplica con retardo). */
  readonly busquedaTabla = signal('');

  protected readonly orden = this.tabla.orden;
  protected readonly direccion = this.tabla.direccion;

  /** Campos por los que se pueden agrupar las filas. */
  protected readonly camposAgrupacion: CampoAgrupacion[] = [
    'ola',
    'estado',
    'caminosugerido',
    'caminodecidido',
    'proceso'
  ];

  /** Etiquetas legibles de los campos de agrupación. */
  protected readonly etiquetasAgrupacion = ETIQUETAS_AGRUPACION;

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

  /** Opciones del filtro de la columna «Proceso» (filtro múltiple). */
  protected readonly opcionesProceso = computed<OpcionFiltro[]>(() =>
    this.tabla.procesos().map(item => ({
      valor: item.valor,
      label: item.label,
      clave: 'proceso'
    }))
  );

  protected readonly estadoFiltro = computed(() => this.tabla.estadosSel());
  protected readonly caminoSugeridoFiltro = computed(() => this.tabla.caminosSugeridosSel());
  protected readonly caminoDecididoFiltro = computed(() => this.tabla.caminosDecididosSel());
  protected readonly procesoFiltro = computed(() => this.tabla.procesosSel());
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
    agruparFilas(this.equipo(), this.tabla.agruparPor() as CampoAgrupacion | '')
  );

  /** Propuesta seleccionada para decidir. */
  readonly enDecision = signal<PropuestaJefe | null>(null);
  readonly justificacion = signal('');
  readonly errorDecision = signal<string | null>(null);
  readonly decidiendo = signal(false);

  readonly indicadores = computed(() => {
    const equipo = this.equipo();
    const pendientes = this.pendientes();

    return [
      {
        titulo: 'Equipo',
        valor: equipo.length,
        icono: 'bi-people',
        variante: 'primary' as const
      },
      {
        titulo: 'Por aprobar',
        valor: pendientes.length,
        icono: 'bi-hourglass-split',
        variante: 'warning' as const
      },
      {
        titulo: 'Horas/mes',
        valor: equipo.reduce((total, p) => total + (p.horasMesTotal ?? 0), 0),
        icono: 'bi-clock-history',
        variante: 'info' as const
      },
      {
        titulo: 'En progreso',
        valor: equipo.filter(p => p.estadoPropuesta === 'en_progreso').length,
        icono: 'bi-arrow-repeat',
        variante: 'secondary' as const
      },
      {
        titulo: 'Ejecutadas',
        valor: equipo.filter(p => p.estadoPropuesta === 'ejecutada').length,
        icono: 'bi-check2-circle',
        variante: 'success' as const
      }
    ];
  });

  /** Solicitudes pendientes: la fuente de verdad para el botón de decidir. */
  protected pendienteDe(idPropuesta: number): SolicitudAprobacionPendiente | undefined {
    return this.pendientes().find(item => item.idPropuesta === idPropuesta);
  }

  ngOnInit(): void {
    this.tabla.cargarCatalogos();
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);

    const filtro = this.tabla.construirFiltro('equipo', this.page(), this.pageSize());

    this.propuestaService.listarEquipo(filtro).subscribe({
      next: respuesta => {
        this.equipo.set(respuesta.items);
        this.total.set(respuesta.total);
        this.cargando.set(false);
      },
      error: error => {
        this.error.set(extraerErrorApi(error).mensaje);
        this.cargando.set(false);
      }
    });

    this.propuestaService.aprobacionesPendientes().subscribe({
      next: pendientes => this.pendientes.set(pendientes),
      error: () => this.pendientes.set([])
    });
  }

  protected aplicarFiltros(): void {
    this.page.set(1);
    this.cargar();
  }

  /** Cambia el orden de la tabla (clic en el icono de orden). */
  protected ordenar(evento: { columna: string; direccion: DireccionOrden }): void {
    this.tabla.aplicarOrden(evento.columna, evento.direccion);
    this.aplicarFiltros();
  }

  /** Aplica el filtro elegido en el desplegable de una columna. */
  protected filtrar(evento: { clave: string; valor: string | number | boolean | null }): void {
    this.tabla.aplicarFiltro(evento.clave, evento.valor);
    this.aplicarFiltros();
  }

  /** Aplica el rango de horas al mes. */
  protected aplicarRangoHoras(rango: { min: number | null; max: number | null }): void {
    this.tabla.aplicarRangoHoras(rango);
    this.aplicarFiltros();
  }

  /** Aplica el rango de fechas. */
  protected aplicarRangoFechas(rango: { desde: string; hasta: string }): void {
    this.tabla.aplicarRangoFechas(rango);
    this.aplicarFiltros();
  }

  /** Cambia el campo por el que se agrupan las filas. */
  protected cambiarAgrupacion(campo: string): void {
    this.tabla.agruparPor.set(campo as CampoAgrupacion | '');
  }

  /** Búsqueda con retardo para no disparar una petición por cada tecla. */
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

  /** Limpia la búsqueda de la tabla. */
  protected limpiarBusqueda(): void {
    if (this.temporizadorBusqueda) {
      clearTimeout(this.temporizadorBusqueda);
      this.temporizadorBusqueda = null;
    }

    this.busquedaTabla.set('');
    this.tabla.busqueda.set('');
    this.aplicarFiltros();
  }

  /** Quita todos los filtros y el orden aplicados. */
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

  // ---------------------------------------------------------------- Decisión

  protected abrirDecision(propuesta: PropuestaJefe): void {
    this.enDecision.set(propuesta);
    this.justificacion.set('');
    this.errorDecision.set(null);
  }

  protected cerrarDecision(): void {
    this.enDecision.set(null);
    this.justificacion.set('');
    this.errorDecision.set(null);
  }

  protected async decidir(propuesta: PropuestaJefe, decision: 'aprobada' | 'rechazada'): Promise<void> {
    const justificacion = this.justificacion().trim();

    if (justificacion.length < 10) {
      this.errorDecision.set('La justificación es obligatoria y debe tener al menos 10 caracteres.');
      return;
    }

    const confirmacion = await Swal.fire({
      title: decision === 'aprobada' ? '¿Aprobar la propuesta?' : '¿Rechazar la propuesta?',
      text: decision === 'aprobada'
        ? 'La propuesta queda respaldada por su jefe inmediato.'
        : 'La propuesta se rechaza y el autor verá el motivo.',
      icon: decision === 'aprobada' ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonText: decision === 'aprobada' ? 'Aprobar' : 'Rechazar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.decidiendo.set(true);
    this.errorDecision.set(null);

    this.propuestaService.decidir(propuesta.idPropuesta, { decision, justificacion }).subscribe({
      next: () => {
        this.decidiendo.set(false);
        this.cerrarDecision();
        this.cargar();
        this.notificar('exito', decision === 'aprobada' ? 'Propuesta aprobada' : 'Propuesta rechazada');
      },
      error: error => {
        this.decidiendo.set(false);
        this.errorDecision.set(extraerErrorApi(error).mensaje);
      }
    });
  }

  protected async notificar(icono: 'exito' | 'error', texto: string): Promise<void> {
    await Swal.fire({
      icon: icono === 'exito' ? 'success' : 'error',
      title: texto,
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2500
    });
  }
}
