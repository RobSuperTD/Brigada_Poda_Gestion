import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import { AreaOrganizacion, CatalogoItem } from '../../core/models/catalogo.model';
import {
  AccionMasivaPayload,
  EstadoPropuesta,
  Propuesta,
  ResumenPropuestas
} from '../../core/models/propuesta.model';
import { Ola } from '../../core/models/ola.model';
import { environment } from '../../environments/environment';
import { CatalogoService } from '../../core/services/catalogo.service';
import { OlaService } from '../../core/services/ola.service';
import { FiltrosGuardadosService, FiltroGuardado } from '../../core/services/filtros-guardados.service';
import { FiltrosUrlService } from '../../core/services/filtros-url.service';
import { PropuestaService } from '../../core/services/propuesta.service';
import { extraerErrorApi } from '../../core/utils/error-api.util';
import { BadgeEstadoComponent } from '../../shared/components/badge-estado/badge-estado.component';
import { EstadoVacioComponent } from '../../shared/components/estado-vacio/estado-vacio.component';
import { PanelClasificacionComponent } from '../../shared/components/panel-clasificacion/panel-clasificacion.component';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

/**
 * Backlog del Comité de Poda (ÉPICA D): tabla con filtros combinables, resumen estadístico,
 * panel de clasificación, acciones masivas, acción a tomar, cambio de estado y solicitud de
 * aprobación del jefe inmediato.
 */
@Component({
  selector: 'app-backlog',
  imports: [
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    DatePipe,
    DecimalPipe,
    BadgeEstadoComponent,
    EstadoVacioComponent,
    PanelClasificacionComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './backlog.component.html',
  styleUrl: './backlog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BacklogComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);
  private readonly catalogoService = inject(CatalogoService);
  private readonly filtrosGuardados = inject(FiltrosGuardadosService);
  private readonly filtrosUrl = inject(FiltrosUrlService);
  private readonly olaService = inject(OlaService);
  private temporizadorBusqueda: ReturnType<typeof setTimeout> | null = null;

  readonly cargando = signal(true);
  /** Indica que la exportacion CSV esta en curso. */
  readonly exportando = signal(false);
  readonly propuestas = signal<Propuesta[]>([]);
  readonly resumen = signal<ResumenPropuestas | null>(null);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(25);
  readonly error = signal<string | null>(null);

  // ---------------------------------------------------------------- Filtros
  readonly busqueda = signal('');
  readonly estado = signal('');
  readonly caminoDecidido = signal('');
  readonly criticidad = signal('');
  readonly proceso = signal('');
  readonly area = signal('');
  readonly subarea = signal('');
  readonly requiereAprobacion = signal<'' | 'true' | 'false'>('');
  readonly horasMesMin = signal<number | null>(null);
  readonly horasMesMax = signal<number | null>(null);
  readonly desde = signal('');
  readonly hasta = signal('');
  readonly orden = signal<'fecha' | 'horas' | 'criticidad'>('fecha');
  /** Filtra por ola (id). */
  readonly olaId = signal<number | null>(null);
  /** Agrupa las filas de la tabla por ola. */
  readonly agruparPorOla = signal(false);
  /** Texto del buscador de la tabla (se aplica con retardo para no saturar la API). */
  readonly busquedaTabla = signal('');

  readonly procesos = signal<CatalogoItem[]>([]);
  readonly caminos = signal<CatalogoItem[]>([]);
  readonly criticidades = signal<CatalogoItem[]>([]);
  readonly areas = signal<AreaOrganizacion[]>([]);
  readonly olas = signal<Ola[]>([]);

  // ---------------------------------------------------------------- Selección
  readonly seleccionadas = signal<number[]>([]);

  // ---------------------------------------------------------------- Paneles
  readonly clasificando = signal<Propuesta | null>(null);
  readonly asignandoAccion = signal<Propuesta | null>(null);
  readonly accionTexto = signal('');
  readonly accionResponsable = signal('');
  readonly errorPanel = signal<string | null>(null);

  readonly estados: { valor: EstadoPropuesta; texto: string }[] = [
    { valor: 'nueva', texto: 'Nueva' },
    { valor: 'revisada', texto: 'Revisada' },
    { valor: 'en_progreso', texto: 'En progreso' },
    { valor: 'ejecutada', texto: 'Ejecutada' },
    { valor: 'cerrada', texto: 'Cerrada' }
  ];

  /**
   * Subáreas de la fuente organizacional externa, filtradas por el área seleccionada.
   * La relación es jerárquica: cada área trae sus subáreas.
   */
  readonly subareasVisibles = computed(() => {
    const area = this.area();
    if (!area) {
      return this.areas().flatMap(item => item.subareas);
    }

    return this.areas()
      .find(item => item.area === area)
      ?.subareas ?? [];
  });

  /**
   * Filas de la tabla agrupadas por ola (solo cuando el usuario activa la agrupación).
   * Las propuestas sin ola se agrupan al final.
   */
  readonly gruposPorOla = computed(() => {
    const items = this.propuestas();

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

  /** Etiqueta legible de una ola del catálogo. */
  protected etiquetaOla(id: number | null): string {
    if (id === null) return 'Sin ola asignada';
    return this.olas().find(ola => ola.idOla === id)?.nombre ?? `Ola ${id}`;
  }

  readonly indicadores = computed(() => {
    const resumen = this.resumen();

    return [
      {
        titulo: 'Propuestas',
        valor: resumen?.total ?? this.total(),
        icono: 'bi-clipboard-data',
        variante: 'primary' as const
      },
      {
        titulo: 'Sin clasificar',
        valor: resumen?.sinClasificar ?? 0,
        icono: 'bi-inbox',
        variante: 'secondary' as const
      },
      {
        titulo: 'Por aprobar',
        valor: resumen?.requierenAprobacion ?? 0,
        icono: 'bi-hourglass-split',
        variante: 'warning' as const
      },
      {
        titulo: 'Ejecutadas',
        valor: resumen?.porEstado?.['ejecutada'] ?? 0,
        icono: 'bi-check2-circle',
        variante: 'success' as const
      },
      {
        titulo: 'Horas/mes',
        valor: resumen?.horasMesTotal ?? 0,
        icono: 'bi-clock-history',
        variante: 'info' as const
      },
      {
        titulo: '% macroproyecto',
        valor: resumen?.porcentajeMacroproyecto ?? 0,
        icono: 'bi-diagram-3',
        variante: 'secondary' as const
      }
    ];
  });

  ngOnInit(): void {
    this.cargarCatalogos();
    this.restaurarFiltrosDeUrl();
    this.cargar();
  }

  /**
   * Restaura el corte de trabajo que viene en la URL (un enlace compartido con filtros).
   */
  private restaurarFiltrosDeUrl(): void {
    const filtros = this.filtrosUrl.filtros();

    if (filtros.busqueda !== undefined) this.busqueda.set(filtros.busqueda ?? '');
    if (filtros.estado !== undefined) this.estado.set(filtros.estado ?? '');
    if (filtros.caminoDecidido !== undefined) this.caminoDecidido.set(filtros.caminoDecidido ?? '');
    if (filtros.criticidad !== undefined) this.criticidad.set(filtros.criticidad ?? '');
    if (filtros.proceso !== undefined) this.proceso.set(filtros.proceso ?? '');
    if (filtros.area !== undefined) this.area.set(filtros.area ?? '');
    if (filtros.subarea !== undefined) this.subarea.set(filtros.subarea ?? '');
    if (filtros.desde !== undefined) this.desde.set(filtros.desde ?? '');
    if (filtros.hasta !== undefined) this.hasta.set(filtros.hasta ?? '');
    if (filtros.orden !== undefined) this.orden.set(filtros.orden);
    if (filtros.horasMesMin !== undefined) this.horasMesMin.set(filtros.horasMesMin);
    if (filtros.horasMesMax !== undefined) this.horasMesMax.set(filtros.horasMesMax);

    if (filtros.requiereAprobacion !== undefined) {
      this.requiereAprobacion.set(filtros.requiereAprobacion ? 'true' : 'false');
    }
  }

  private cargarCatalogos(): void {
    this.catalogoService.listar('proceso').subscribe(items => this.procesos.set(items));
    this.catalogoService.listar('camino').subscribe(items =>
      this.caminos.set(items.filter(item => item.tipo === 'decidido'))
    );
    this.catalogoService.listar('criticidad').subscribe(items => this.criticidades.set(items));
    this.catalogoService.areas().subscribe(items => this.areas.set(items));
    this.olaService.listar().subscribe(items => this.olas.set(items));
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);

    const filtro = {
      alcance: 'backlog' as const,
      estado: this.estado() || null,
      busqueda: this.busqueda() || null,
      caminoDecidido: this.caminoDecidido() || null,
      criticidad: this.criticidad() || null,
      proceso: this.proceso() || null,
      area: this.area() || null,
      subarea: this.subarea() || null,
      requiereAprobacion: this.requiereAprobacion() === '' ? null : this.requiereAprobacion() === 'true',
      horasMesMin: this.horasMesMin(),
      horasMesMax: this.horasMesMax(),
      desde: this.desde() || null,
      hasta: this.hasta() || null,
      orden: this.orden(),
      olaId: this.olaId(),
      page: this.page(),
      pageSize: this.pageSize()
    };

    this.propuestaService.listar(filtro).subscribe({
      next: respuesta => {
        this.propuestas.set(respuesta.items);
        this.total.set(respuesta.total);
        this.seleccionadas.set([]);
        this.cargando.set(false);
      },
      error: error => {
        this.error.set(extraerErrorApi(error).mensaje);
        this.cargando.set(false);
      }
    });

    this.propuestaService.resumen(filtro).subscribe({
      next: resumen => this.resumen.set(resumen),
      error: () => this.resumen.set(null)
    });
  }

  protected aplicarFiltros(): void {
    this.page.set(1);
    this.sincronizarUrl();
    this.cargar();
  }

  /**
   * Búsqueda en la tabla: se aplica con un retardo corto para no disparar una petición por
   * cada tecla, y se puede cancelar con la X.
   */
  protected buscar(texto: string): void {
    this.busquedaTabla.set(texto);

    if (this.temporizadorBusqueda) {
      clearTimeout(this.temporizadorBusqueda);
    }

    this.temporizadorBusqueda = setTimeout(() => {
      this.busqueda.set(texto.trim());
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
    this.busqueda.set('');
    this.aplicarFiltros();
  }

  /** Escribe el corte actual en la URL para poder compartirlo y conservarlo al recargar. */
  private sincronizarUrl(): void {
    this.filtrosUrl.escribir({
      busqueda: this.busqueda(),
      estado: this.estado(),
      caminoDecidido: this.caminoDecidido(),
      criticidad: this.criticidad(),
      proceso: this.proceso(),
      area: this.area(),
      subarea: this.subarea(),
      desde: this.desde(),
      hasta: this.hasta(),
      orden: this.orden(),
      horasMesMin: this.horasMesMin(),
      horasMesMax: this.horasMesMax(),
      requiereAprobacion: this.requiereAprobacion() === '' ? null : this.requiereAprobacion() === 'true',
      olaId: this.olaId()
    });
  }

  protected limpiarFiltros(): void {
    this.busqueda.set('');
    this.estado.set('');
    this.caminoDecidido.set('');
    this.criticidad.set('');
    this.proceso.set('');
    this.area.set('');
    this.subarea.set('');
    this.requiereAprobacion.set('');
    this.horasMesMin.set(null);
    this.horasMesMax.set(null);
    this.desde.set('');
    this.hasta.set('');
    this.orden.set('fecha');
    this.olaId.set(null);
    this.aplicarFiltros();
  }

  // ---------------------------------------------------------------- Filtros guardados

  /** Filtros guardados del usuario para el alcance del backlog. */
  protected get guardados(): FiltroGuardado[] {
    return this.filtrosGuardados.porAlcance('backlog');
  }

  /** Guarda el corte actual con un nombre. */
  protected async guardarFiltro(): Promise<void> {
    const { value: nombre } = await Swal.fire({
      title: 'Guardar este filtro',
      input: 'text',
      inputPlaceholder: 'Ej.: Pendientes de alta criticidad',
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      inputValidator: valor => (!valor || !valor.trim()) ? 'Escribe un nombre.' : undefined
    });

    if (!nombre || !nombre.trim()) {
      return;
    }

    this.filtrosGuardados.guardar(nombre, 'backlog', this.filtrosActuales());
    this.notificar('exito', 'Filtro guardado');
  }

  /** Aplica un filtro guardado. */
  protected aplicarFiltroGuardado(guardado: FiltroGuardado): void {
    const filtros = guardado.filtros;

    this.busqueda.set(filtros.busqueda ?? '');
    this.estado.set(filtros.estado ?? '');
    this.caminoDecidido.set(filtros.caminoDecidido ?? '');
    this.criticidad.set(filtros.criticidad ?? '');
    this.proceso.set(filtros.proceso ?? '');
    this.area.set(filtros.area ?? '');
    this.subarea.set(filtros.subarea ?? '');
    this.desde.set(filtros.desde ?? '');
    this.hasta.set(filtros.hasta ?? '');
    this.orden.set(filtros.orden ?? 'fecha');
    this.horasMesMin.set(filtros.horasMesMin ?? null);
    this.horasMesMax.set(filtros.horasMesMax ?? null);
    this.requiereAprobacion.set(
      filtros.requiereAprobacion === undefined ? '' : filtros.requiereAprobacion ? 'true' : 'false');
    this.olaId.set((filtros['olaId'] as number | undefined) ?? null);

    this.aplicarFiltros();
  }

  /** Elimina un filtro guardado. */
  protected async eliminarFiltroGuardado(guardado: FiltroGuardado): Promise<void> {
    const confirmacion = await Swal.fire({
      title: `¿Eliminar el filtro «${guardado.nombre}»?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.filtrosGuardados.eliminar(guardado.id);
    this.notificar('exito', 'Filtro eliminado');
  }

  /** Filtros actuales, en el formato que se guarda. */
  private filtrosActuales(): Record<string, unknown> {
    return {
      busqueda: this.busqueda(),
      estado: this.estado(),
      caminoDecidido: this.caminoDecidido(),
      criticidad: this.criticidad(),
      proceso: this.proceso(),
      area: this.area(),
      subarea: this.subarea(),
      desde: this.desde(),
      hasta: this.hasta(),
      orden: this.orden(),
      horasMesMin: this.horasMesMin(),
      horasMesMax: this.horasMesMax(),
      requiereAprobacion: this.requiereAprobacion() === '' ? null : this.requiereAprobacion() === 'true',
      olaId: this.olaId()
    };
  }

  // ---------------------------------------------------------------- Exportacion

  /** Descarga el backlog filtrado en CSV. */
  protected exportar(): void {
    this.exportando.set(true);

    this.propuestaService.exportarCsv({
      alcance: 'backlog',
      estado: this.estado(),
      busqueda: this.busqueda(),
      caminoDecidido: this.caminoDecidido(),
      criticidad: this.criticidad(),
      proceso: this.proceso(),
      area: this.area(),
      subarea: this.subarea(),
      desde: this.desde(),
      hasta: this.hasta(),
      horasMesMin: this.horasMesMin(),
      horasMesMax: this.horasMesMax(),
      requiereAprobacion: this.requiereAprobacion() === '' ? null : this.requiereAprobacion() === 'true',
      olaId: this.olaId()
    }).subscribe({
      next: blob => {
        this.exportando.set(false);
        this.descargarBlob(blob, `backlog-propodas-${new Date().toISOString().slice(0, 10)}.csv`);
      },
      error: error => {
        this.exportando.set(false);
        this.notificar('error', extraerErrorApi(error).mensaje);
      }
    });
  }

  /** Guarda el archivo en el disco del usuario. */
  private descargarBlob(blob: Blob, nombreArchivo: string): void {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreArchivo;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
  }

  protected cambiarPagina(pagina: number): void {
    const totalPaginas = this.totalPaginas;
    if (pagina < 1 || pagina > totalPaginas) return;
    this.page.set(pagina);
    this.cargar();
  }

  protected get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize()));
  }

  // ---------------------------------------------------------------- Selección

  protected alternarSeleccion(id: number): void {
    this.seleccionadas.update(actual =>
      actual.includes(id) ? actual.filter(item => item !== id) : [...actual, id]
    );
  }

  protected estaSeleccionada(id: number): boolean {
    return this.seleccionadas().includes(id);
  }

  protected seleccionarTodas(): void {
    const ids = this.propuestas().map(p => p.idPropuesta);
    this.seleccionadas.set(this.seleccionadas().length === ids.length ? [] : ids);
  }

  // ---------------------------------------------------------------- Clasificación

  protected abrirClasificacion(propuesta: Propuesta): void {
    this.errorPanel.set(null);
    this.clasificando.set(propuesta);
  }

  protected cerrarClasificacion(): void {
    this.clasificando.set(null);
  }

  protected clasificacionGuardada(propuesta: Propuesta): void {
    this.propuestas.update(items =>
      items.map(item => (item.idPropuesta === propuesta.idPropuesta ? { ...item, ...propuesta } : item))
    );
    this.clasificando.set(null);
    this.cargar();
  }

  // ---------------------------------------------------------------- Acción a tomar

  protected abrirAccion(propuesta: Propuesta): void {
    this.errorPanel.set(null);
    this.accionTexto.set(propuesta.accionATomar ?? '');
    this.accionResponsable.set(propuesta.responsable ?? '');
    this.asignandoAccion.set(propuesta);
  }

  protected cerrarAccion(): void {
    this.asignandoAccion.set(null);
  }

  protected guardarAccion(): void {
    const propuesta = this.asignandoAccion();
    if (!propuesta) return;

    if (!this.accionTexto().trim()) {
      this.errorPanel.set('La acción a tomar es obligatoria.');
      return;
    }

    this.propuestaService
      .asignarAccion(propuesta.idPropuesta, {
        accion: this.accionTexto().trim(),
        responsable: this.accionResponsable().trim() || null
      })
      .subscribe({
        next: () => {
          this.asignandoAccion.set(null);
          this.cargar();
          this.notificar('exito', 'Acción asignada');
        },
        error: error => this.errorPanel.set(extraerErrorApi(error).mensaje)
      });
  }

  // ---------------------------------------------------------------- Cambio de estado

  protected async cambiarEstado(propuesta: Propuesta, estado: EstadoPropuesta): Promise<void> {
    const confirmacion = await Swal.fire({
      title: `¿Marcar como «${estado.replace('_', ' ')}»?`,
      text: propuesta.actividadProceso,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Cambiar estado',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.propuestaService.cambiarEstado(propuesta.idPropuesta, { estado }).subscribe({
      next: () => {
        this.cargar();
        this.notificar('exito', 'Estado actualizado');
      },
      error: error => this.notificar('error', extraerErrorApi(error).mensaje)
    });
  }

  // ---------------------------------------------------------------- Solicitar aprobación

  protected async solicitarAprobacion(propuesta: Propuesta): Promise<void> {
    const confirmacion = await Swal.fire({
      title: '¿Solicitar aprobación del jefe inmediato?',
      html: `La propuesta «${propuesta.actividadProceso}» se enviará al jefe inmediato de su autor.<br><small>El autor no se expone ante el jefe: se presenta de forma anónima.</small>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Solicitar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.propuestaService.solicitarAprobacion(propuesta.idPropuesta).subscribe({
      next: () => {
        this.cargar();
        this.notificar('exito', 'Aprobación solicitada');
      },
      error: error => this.notificar('error', extraerErrorApi(error).mensaje)
    });
  }

  // ---------------------------------------------------------------- Acciones masivas

  protected async accionMasivaEstado(estado: EstadoPropuesta): Promise<void> {
    const ids = this.seleccionadas();
    if (ids.length === 0) return;

    const confirmacion = await Swal.fire({
      title: `¿Cambiar ${ids.length} propuesta(s) a «${estado.replace('_', ' ')}»?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Aplicar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.ejecutarAccionMasiva({ idsPropuesta: ids, accion: 'estado', estado });
  }

  protected async accionMasivaAprobacion(): Promise<void> {
    const ids = this.seleccionadas();
    if (ids.length === 0) return;

    const confirmacion = await Swal.fire({
      title: `¿Solicitar aprobación para ${ids.length} propuesta(s)?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Solicitar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.ejecutarAccionMasiva({ idsPropuesta: ids, accion: 'aprobacion' });
  }

  private ejecutarAccionMasiva(payload: AccionMasivaPayload): void {
    this.propuestaService.accionesMasivas(payload).subscribe({
      next: resultados => {
        const fallidas = resultados.filter(r => !r.exitosa);
        this.cargar();

        if (fallidas.length === 0) {
          this.notificar('exito', `${resultados.length} propuesta(s) actualizadas`);
          return;
        }

        Swal.fire({
          icon: 'warning',
          title: `${resultados.length - fallidas.length} aplicada(s), ${fallidas.length} con error`,
          text: fallidas.map(f => `• ${f.mensaje}`).join('\n'),
          confirmButtonText: 'Entendido'
        });
      },
      error: error => this.notificar('error', extraerErrorApi(error).mensaje)
    });
  }

  // ---------------------------------------------------------------- Utilidades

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
