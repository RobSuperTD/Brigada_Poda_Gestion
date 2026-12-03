import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import { CatalogoItem } from '../../core/models/catalogo.model';
import {
  AccionMasivaPayload,
  EstadoPropuesta,
  GrupoDuplicado,
  Propuesta,
  ResumenPropuestas
} from '../../core/models/propuesta.model';
import { PropuestaService } from '../../core/services/propuesta.service';
import { TablaPropuestasService } from '../../core/services/tabla-propuestas.service';
import { extraerErrorApi } from '../../core/utils/error-api.util';
import { BadgeValorComponent } from '../../shared/components/badge-valor/badge-valor.component';
import { ColumnaTablaComponent, DireccionOrden, OpcionFiltro } from '../../shared/components/columna-tabla/columna-tabla.component';
import { EstadoVacioComponent } from '../../shared/components/estado-vacio/estado-vacio.component';
import { OlaChipComponent } from '../../shared/components/ola-chip/ola-chip.component';
import { PanelClasificacionComponent } from '../../shared/components/panel-clasificacion/panel-clasificacion.component';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

/**
 * Backlog del Comité de Poda (ÉPICA D): tabla con filtros por columna, orden del servidor,
 * resumen estadístico, panel de clasificación, acciones masivas, acción a tomar, cambio de
 * estado y solicitud de aprobación del jefe inmediato.
 */
@Component({
  selector: 'app-backlog',
  providers: [TablaPropuestasService],
  imports: [
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    DatePipe,
    DecimalPipe,
    BadgeValorComponent,
    ColumnaTablaComponent,
    EstadoVacioComponent,
    OlaChipComponent,
    PanelClasificacionComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './backlog.component.html',
  styleUrl: './backlog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BacklogComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);
  private readonly tabla = inject(TablaPropuestasService);
  private temporizadorBusqueda: ReturnType<typeof setTimeout> | null = null;

  readonly cargando = signal(true);
  /** Indica que la exportación está en curso. */
  readonly exportando = signal(false);
  readonly propuestas = signal<Propuesta[]>([]);
  readonly resumen = signal<ResumenPropuestas | null>(null);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(25);
  readonly error = signal<string | null>(null);

  /** Texto del buscador de la tabla (se aplica con retardo para no saturar la API). */
  readonly busquedaTabla = signal('');
  /** Agrupa las filas de la tabla por ola. */
  readonly agruparPorOla = signal(false);
  /** Grupos de duplicados disponibles para el filtro de la columna «Actividad». */
  readonly gruposDuplicado = signal<GrupoDuplicado[]>([]);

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

  // ---------------------------------------------------------------- Catálogos (para los filtros de columna)

  protected readonly procesos = this.tabla.procesos;
  protected readonly caminos = this.tabla.caminos;
  protected readonly criticidades = this.tabla.criticidades;
  protected readonly areas = this.tabla.areas;
  protected readonly olas = this.tabla.olas;

  protected readonly orden = this.tabla.orden;
  protected readonly direccion = this.tabla.direccion;

  // ---------------------------------------------------------------- Filtros por columna

  /** Opciones del filtro de la columna «Estado». */
  protected readonly opcionesEstado = computed<OpcionFiltro[]>(() =>
    this.tabla.estados().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `estado-${item.valor}`,
      clave: 'estado'
    }))
  );

  /** Opciones del filtro de la columna «Ola». */
  protected readonly opcionesOla = computed<OpcionFiltro[]>(() =>
    this.olas().map(ola => ({
      valor: ola.idOla,
      label: ola.nombre,
      clave: 'olaId'
    }))
  );

  /** Opciones del filtro de la columna «Camino». */
  protected readonly opcionesCamino = computed<OpcionFiltro[]>(() =>
    this.caminos().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `camino-${item.valor}`,
      clave: 'caminoDecidido'
    }))
  );

  /** Opciones del filtro de la columna «Proceso». */
  protected readonly opcionesProceso = computed<OpcionFiltro[]>(() =>
    this.procesos().map(item => ({
      valor: item.valor,
      label: item.label,
      clave: 'proceso'
    }))
  );

  /** Opciones del filtro de la columna «Criticidad». */
  protected readonly opcionesCriticidad = computed<OpcionFiltro[]>(() =>
    this.criticidades().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `criticidad-${item.valor}`,
      clave: 'criticidad'
    }))
  );

  /**
   * Opciones del filtro de la columna «Autor»: el área y la subárea del autor (vienen de
   * la fuente organizacional externa) y si la propuesta requiere aprobación del jefe.
   */
  protected readonly opcionesAutor = computed<OpcionFiltro[]>(() => {
    const opciones: OpcionFiltro[] = [];

    for (const area of this.areas()) {
      opciones.push({ valor: area.area, label: area.label, grupo: 'Área', clave: 'area' });
    }

    for (const subarea of this.tabla.subareasVisibles()) {
      opciones.push({ valor: subarea.subarea, label: subarea.label, grupo: 'Subárea', clave: 'subarea' });
    }

    opciones.push({ valor: 'true', label: 'Sí', grupo: 'Requiere aprobación', clave: 'requiereAprobacion' });
    opciones.push({ valor: 'false', label: 'No', grupo: 'Requiere aprobación', clave: 'requiereAprobacion' });

    return opciones;
  });

  /** Opciones del filtro de la columna «Actividad»: grupos de duplicados. */
  protected readonly opcionesDuplicado = computed<OpcionFiltro[]>(() =>
    this.gruposDuplicado().map(grupo => ({
      valor: grupo.idGrupoDuplicado,
      label: `${grupo.codigo} · ${grupo.nombre}`,
      clave: 'grupoDuplicadoId'
    }))
  );

  // ---------------------------------------------------------------- Valores activos de los filtros

  protected readonly estadoFiltro = computed(() => this.tabla.estado() || null);
  protected readonly caminoFiltro = computed(() => this.tabla.caminoDecidido() || null);
  protected readonly criticidadFiltro = computed(() => this.tabla.criticidad() || null);
  protected readonly procesoFiltro = computed(() => this.tabla.proceso() || null);
  protected readonly olaFiltro = computed(() => this.tabla.olaId());
  protected readonly grupoDuplicadoId = computed(() => this.tabla.grupoDuplicadoId());

  /** El filtro de la columna «Autor» muestra el área, la subárea o la aprobación. */
  protected readonly autorFiltro = computed(() => {
    if (this.tabla.area()) return this.tabla.area();
    if (this.tabla.subarea()) return this.tabla.subarea();
    if (this.tabla.requiereAprobacion()) return this.tabla.requiereAprobacion();
    return null;
  });

  protected readonly rangoHoras = computed(() => ({
    min: this.tabla.horasMesMin(),
    max: this.tabla.horasMesMax()
  }));

  protected readonly rangoFechas = computed(() => ({
    desde: this.tabla.desde(),
    hasta: this.tabla.hasta()
  }));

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
      }
    ];
  });

  ngOnInit(): void {
    this.tabla.cargarCatalogos();
    this.propuestaService.gruposDuplicados().subscribe(items => this.gruposDuplicado.set(items));
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);

    const filtro = this.tabla.construirFiltro('backlog', this.page(), this.pageSize());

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

  /** Aplica un cambio (filtro, orden o rango) y vuelve a cargar la tabla. */
  protected aplicarFiltros(): void {
    this.page.set(1);
    this.cargar();
  }

  /** Cambia el orden de la tabla (clic en el encabezado). */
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

  // ---------------------------------------------------------------- Exportacion

  /** Descarga el backlog filtrado en Excel. */
  protected exportar(): void {
    this.exportando.set(true);

    const filtro = this.tabla.construirFiltro('backlog', 1, this.pageSize());

    this.propuestaService.exportarXlsx(filtro).subscribe({
      next: blob => {
        this.exportando.set(false);
        this.descargarBlob(blob, `backlog-propuestas-${new Date().toISOString().slice(0, 10)}.xlsx`);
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
