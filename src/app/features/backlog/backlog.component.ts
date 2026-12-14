import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  TemplateRef,
  ViewContainerRef,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import { CatalogoItem } from '../../core/models/catalogo.model';
import {
  AccionMasivaPayload,
  ClasificarPropuestaPayload,
  EstadoPropuesta,
  GrupoDuplicado,
  Propuesta,
  ResumenPropuestas
} from '../../core/models/propuesta.model';
import { PanelFlotanteService } from '../../core/services/panel-flotante.service';
import { PerfilService } from '../../core/services/perfil.service';
import { PropuestaService } from '../../core/services/propuesta.service';
import { TablaPropuestasService } from '../../core/services/tabla-propuestas.service';
import { CampoAgrupacion, ETIQUETAS_AGRUPACION, agruparFilas } from '../../core/utils/agrupacion-tabla.util';
import { extraerErrorApi } from '../../core/utils/error-api.util';
import { BadgeValorComponent } from '../../shared/components/badge-valor/badge-valor.component';
import { ColumnaTablaComponent, DireccionOrden, OpcionFiltro } from '../../shared/components/columna-tabla/columna-tabla.component';
import { EstadoVacioComponent } from '../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../shared/components/loader/loader.component';
import { OlaChipComponent } from '../../shared/components/ola-chip/ola-chip.component';
import { PanelClasificacionComponent } from '../../shared/components/panel-clasificacion/panel-clasificacion.component';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

/**
 * Backlog del Comité de Poda (ÉPICA D): tabla con filtros por columna, orden del servidor,
 * resumen estadístico, panel de clasificación, bulk actions y exportación a XLSX.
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
    LoaderComponent,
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
  private readonly perfilService = inject(PerfilService);
  private readonly tabla = inject(TablaPropuestasService);
  private readonly paneles = inject(PanelFlotanteService);
  private readonly vista = inject(ViewContainerRef);
  private temporizadorBusqueda: ReturnType<typeof setTimeout> | null = null;

  readonly cargando = signal(true);
  /** Indica que la exportación está en curso. */
  readonly exportando = signal(false);
  readonly propuestas = signal<Propuesta[]>([]);
  readonly resumen = signal<ResumenPropuestas | null>(null);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(15);
  readonly error = signal<string | null>(null);

  /** Texto del buscador de la tabla (se aplica con retardo para no saturar la API). */
  readonly busquedaTabla = signal('');
  /** Grupos de duplicados disponibles para el filtro de la columna «Actividad». */
  readonly gruposDuplicado = signal<GrupoDuplicado[]>([]);

  // ---------------------------------------------------------------- Selección
  readonly seleccionadas = signal<number[]>([]);

  // ---------------------------------------------------------------- Paneles
  readonly clasificando = signal<Propuesta | null>(null);
  readonly errorPanel = signal<string | null>(null);

  /** Plantilla con el menú de cambio de estado (se monta en la capa de superposición). */
  readonly plantillaMenuEstado = viewChild.required<TemplateRef<unknown>>('menuEstado');

  /**
   * Indica si el menú de estado de una propuesta está abierto. Se deriva del servicio de
   * paneles, que es la única fuente de verdad: el menú se cierra también con un clic fuera
   * o con la tecla Escape.
   */
  protected menuEstadoAbierto(idPropuesta: number): boolean {
    return this.paneles.estaAbierto(`estado-${idPropuesta}`);
  }

  /** Campos por los que se puede agrupar el backlog. */
  protected readonly camposAgrupacion: CampoAgrupacion[] = [
    'autor',
    'ola',
    'estado',
    'caminosugerido',
    'caminodecidido',
    'proceso',
    'responsable'
  ];

  /** Etiquetas legibles de los campos de agrupación. */
  protected readonly etiquetasAgrupacion = ETIQUETAS_AGRUPACION;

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
  protected readonly miembrosComite = this.tabla.miembrosComite;

  protected readonly orden = this.tabla.orden;
  protected readonly direccion = this.tabla.direccion;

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
    this.olas().map(ola => ({
      valor: ola.idOla,
      label: ola.nombre,
      clave: 'olaId'
    }))
  );

  /** Opciones del filtro de la columna «Camino sugerido» (filtro múltiple). */
  protected readonly opcionesCaminoSugerido = computed<OpcionFiltro[]>(() =>
    this.caminos().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `camino-${item.valor}`,
      clave: 'caminoSugerido'
    }))
  );

  /** Opciones del filtro de la columna «Camino decidido» (filtro múltiple). */
  protected readonly opcionesCaminoDecidido = computed<OpcionFiltro[]>(() =>
    this.caminos().map(item => ({
      valor: item.valor,
      label: item.label,
      badge: `camino-${item.valor}`,
      clave: 'caminoDecidido'
    }))
  );

  /** Opciones del filtro de la columna «Proceso» (filtro múltiple). */
  protected readonly opcionesProceso = computed<OpcionFiltro[]>(() =>
    this.procesos().map(item => ({
      valor: item.valor,
      label: item.label,
      clave: 'proceso'
    }))
  );

  /** Opciones del filtro de la columna «Responsable» (miembros del Comité). */
  protected readonly opcionesResponsable = computed<OpcionFiltro[]>(() =>
    this.miembrosComite().map(item => ({
      valor: item.valor,
      label: item.label,
      clave: 'responsable'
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

  /** Opciones del filtro de la columna «Grupo Duplicados». */
  protected readonly opcionesDuplicado = computed<OpcionFiltro[]>(() =>
    this.gruposDuplicado().map(grupo => ({
      valor: grupo.idGrupoDuplicado,
      label: `${grupo.codigo} · ${grupo.nombre}`,
      clave: 'grupoDuplicadoId'
    }))
  );

  // ---------------------------------------------------------------- Valores activos de los filtros

  protected readonly estadoFiltro = computed(() => this.tabla.estadosSel());
  protected readonly caminoSugeridoFiltro = computed(() => this.tabla.caminosSugeridosSel());
  protected readonly caminoDecididoFiltro = computed(() => this.tabla.caminosDecididosSel());
  protected readonly procesoFiltro = computed(() => this.tabla.procesosSel());
  protected readonly olaFiltro = computed(() => this.tabla.olasSel());
  protected readonly criticidadFiltro = computed(() => this.tabla.criticidad() || null);
  protected readonly responsableFiltro = computed(() => this.tabla.responsablesSel());
  protected readonly grupoDuplicadoFiltro = computed(() => this.tabla.gruposDuplicadoSel());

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

  /** Campo de agrupación elegido. */
  protected readonly agruparPor = this.tabla.agruparPor;

  /** Deja la tabla solo con las propuestas que tengo asignadas como responsable. */
  protected readonly soloMisResponsables = this.tabla.soloMiResponsable;

  /**
   * El interruptor solo se muestra si el usuario en sesion esta en el catalogo de
   * responsables (`persona_rol`): si no, el filtro no devolveria nada.
   */
  protected readonly puedeFiltrarPorResponsable = computed(() => {
    const documento = this.perfilService.perfil()?.documento;
    if (!documento) {
      return false;
    }

    return this.miembrosComite().some(miembro => miembro.valor === documento);
  });

  /** Activa o desactiva el filtro de «solo mis responsables». */
  protected cambiarSoloMisResponsables(valor: boolean): void {
    this.tabla.soloMiResponsable.set(valor);
    this.aplicarFiltros();
  }

  /** Filas agrupadas por el campo elegido (sobre la página actual). */
  protected readonly grupos = computed(() =>
    agruparFilas(this.propuestas(), this.tabla.agruparPor() as CampoAgrupacion | '')
  );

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

  // ---------------------------------------------------------------- Cambio de estado

  /** Abre o cierra el menú de cambio de estado de una fila. */
  protected alternarMenuEstado(propuesta: Propuesta, origen: HTMLElement): void {
    const id = `estado-${propuesta.idPropuesta}`;

    if (this.paneles.estaAbierto(id)) {
      this.paneles.cerrar();
      return;
    }

    this.paneles.abrir(
      id,
      this.plantillaMenuEstado(),
      { propuesta },
      { origen, alineacion: 'fin', ancho: 200 },
      this.vista
    );
  }

  protected async cambiarEstado(propuesta: Propuesta, estado: EstadoPropuesta): Promise<void> {
    this.paneles.cerrar();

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

  // ---------------------------------------------------------------- Bulk actions

  /** Bulk action: cambiar el estado de todas las propuestas seleccionadas. */
  protected async accionMasivaEstado(estado: EstadoPropuesta): Promise<void> {
    const ids = this.seleccionadas();
    if (ids.length === 0) return;

    const confirmacion = await Swal.fire({
      title: `¿Cambiar ${ids.length} propuesta(s) a «${estado.replace('_', ' ')}»?`,
      text: 'La acción se aplicará a todas las propuestas seleccionadas.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Aplicar a todas',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.ejecutarAccionMasiva({ idsPropuesta: ids, accion: 'estado', estado });
  }

  /** Miembro del Comité elegido para la asignación en bloque. */
  readonly responsableMasivo = signal<string | null>(null);

  /** Indica que el selector de responsable en bloque está abierto. */
  readonly responsableMasivoAbierto = signal(false);

  /** Abre el selector del responsable para la asignación en bloque. */
  protected abrirResponsableMasivo(): void {
    this.responsableMasivo.set(null);
    this.responsableMasivoAbierto.set(true);
  }

  /** Cierra el selector del responsable en bloque. */
  protected cerrarResponsableMasivo(): void {
    this.responsableMasivoAbierto.set(false);
  }

  /** Bulk action: asignar un miembro del Comité como responsable de todas las seleccionadas. */
  protected async accionMasivaAsignar(responsableDocumento: string | null): Promise<void> {
    const ids = this.seleccionadas();
    if (ids.length === 0 || !responsableDocumento) return;

    const responsable = this.miembrosComite().find(item => item.valor === responsableDocumento);
    const nombre = responsable?.label ?? 'el miembro del Comité';

    const confirmacion = await Swal.fire({
      title: `¿Asignar ${nombre} a ${ids.length} propuesta(s)?`,
      text: 'La acción se aplicará a todas las propuestas seleccionadas.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Aplicar a todas',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.responsableMasivoAbierto.set(false);
    this.ejecutarAccionMasiva({ idsPropuesta: ids, accion: 'asignar', responsableDocumento });
  }

  /** Indica que el modal de clasificación en bloque está abierto. */
  readonly clasificacionMasivaAbierta = signal(false);

  /** Abre el modal de clasificación en bloque. */
  protected abrirClasificacionMasiva(): void {
    this.clasificacionMasiva.set({});
    this.clasificacionMasivaAbierta.set(true);
  }

  /** Cierra el modal de clasificación en bloque. */
  protected cerrarClasificacionMasiva(): void {
    this.clasificacionMasivaAbierta.set(false);
  }

  /** Bulk action: aplicar la misma clasificación a todas las propuestas seleccionadas. */
  protected async accionMasivaClasificar(): Promise<void> {
    const ids = this.seleccionadas();
    if (ids.length === 0) return;

    const clasificacion = this.clasificacionMasiva();
    const resumen = this.resumenClasificacion(clasificacion);

    const confirmacion = await Swal.fire({
      title: `¿Aplicar la clasificación a ${ids.length} propuesta(s)?`,
      html: `Se aplicará a <strong>todas</strong> las propuestas seleccionadas.<br><small>${resumen}</small>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Aplicar a todas',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.clasificacionMasivaAbierta.set(false);
    this.ejecutarAccionMasiva({ idsPropuesta: ids, accion: 'clasificar', clasificacion });
  }

  /** Clasificación que se aplica en bloque (solo los campos diligenciados). */
  readonly clasificacionMasiva = signal<ClasificarPropuestaPayload>({});

  /** Actualiza un campo de la clasificación masiva. */
  protected actualizarClasificacionMasiva<K extends keyof ClasificarPropuestaPayload>(
    campo: K,
    valor: ClasificarPropuestaPayload[K]
  ): void {
    this.clasificacionMasiva.update(actual => ({ ...actual, [campo]: valor }));
  }

  /** Descripción legible de la clasificación masiva que se va a aplicar. */
  private resumenClasificacion(clasificacion: ClasificarPropuestaPayload): string {
    const partes: string[] = [];

    if (clasificacion.caminoDecididoId) {
      const camino = this.caminos().find(item => item.id === clasificacion.caminoDecididoId);
      partes.push(`Camino decidido: ${camino?.label ?? '—'}`);
    }

    if (clasificacion.criticidadId) {
      const criticidad = this.criticidades().find(item => item.id === clasificacion.criticidadId);
      partes.push(`Criticidad: ${criticidad?.label ?? '—'}`);
    }

    if (clasificacion.procesoId) {
      const proceso = this.procesos().find(item => item.id === clasificacion.procesoId);
      partes.push(`Proceso: ${proceso?.label ?? '—'}`);
    }

    if (clasificacion.responsableDocumento) {
      const responsable = this.miembrosComite().find(item => item.valor === clasificacion.responsableDocumento);
      partes.push(`Responsable: ${responsable?.label ?? '—'}`);
    }

    return partes.length ? partes.join(' · ') : 'No se ha diligenciado ningún campo.';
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
