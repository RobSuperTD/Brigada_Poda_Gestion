import { Directive, Signal, TemplateRef, ViewContainerRef, computed, inject, signal } from '@angular/core';

import { PropuestaGestion, ResumenGestion } from '../../core/models/gestion.model';
import { GestionService } from '../../core/services/gestion.service';
import { PanelFlotanteService } from '../../core/services/panel-flotante.service';
import { PerfilService } from '../../core/services/perfil.service';
import { TablaGestionService } from '../../core/services/tabla-gestion.service';
import {
  CampoAgrupacionGestion,
  ETIQUETAS_AGRUPACION_GESTION,
  agruparGestion
} from '../../core/utils/agrupacion-gestion.util';
import { extraerErrorApi } from '../../core/utils/error-api.util';
import { CAMINOS_DECISION, OPCIONES_CAMINO, OPCIONES_ESTADO, etiquetaCamino, etiquetaEstado } from '../../core/utils/gestion.util';
import { DireccionOrden, OpcionFiltro } from '../../shared/components/columna-tabla/columna-tabla.component';

/**
 * Comportamiento común de las tablas del flujo nuevo (backlog de la brigada y «Gestionar decisiones»), con el mismo patrón
 * que las del flujo anterior: tarjetas de estadísticas arriba, búsqueda en la cabecera de la tabla, agrupación con un
 * desplegable, filtros y orden en el encabezado de cada columna (`th[appColumna]`), paginación de 15 y
 * columna de acciones fija a la derecha. Cada pantalla provee su propio `TablaGestionService`.
 */
@Directive()
export abstract class TablaGestionBase {
  protected readonly gestion = inject(GestionService);
  protected readonly tabla = inject(TablaGestionService);
  protected readonly paneles = inject(PanelFlotanteService);
  protected readonly vista = inject(ViewContainerRef);
  protected readonly perfilService = inject(PerfilService);

  private temporizadorBusqueda: ReturnType<typeof setTimeout> | null = null;

  /** `backlog` (brigada) o `lider` (las propuestas donde el usuario es líder). */
  protected abstract readonly alcance: 'backlog' | 'lider';

  /** Campos por los que se puede agrupar esta tabla. */
  protected abstract readonly camposAgrupacion: CampoAgrupacionGestion[];

  /**
   * Plantilla del menú de decisión de una fila (se monta en la capa de superposición). Solo la usan las tablas que
   * deciden con un menú; las que abren un modal no la necesitan.
   */
  protected readonly plantillaMenuDecision?: Signal<TemplateRef<unknown>>;

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  protected readonly items = signal<PropuestaGestion[]>([]);
  protected readonly total = signal(0);
  protected readonly resumen = signal<ResumenGestion | null>(null);
  protected readonly page = signal(1);
  /** Paginación por defecto: 15 registros. */
  protected readonly pageSize = signal(15);
  protected readonly busquedaTabla = signal('');

  protected readonly orden = this.tabla.orden;
  protected readonly direccion = this.tabla.direccion;
  protected readonly agruparPor = this.tabla.agruparPor;
  protected readonly etiquetasAgrupacion = ETIQUETAS_AGRUPACION_GESTION;
  protected readonly caminosDecision = CAMINOS_DECISION;
  protected readonly etiquetaCamino = etiquetaCamino;
  protected readonly etiquetaEstado = etiquetaEstado;

  // ---------------------------------------------------------------- Opciones y valores de los filtros de columna

  protected readonly opcionesEstado: OpcionFiltro[] = OPCIONES_ESTADO.map(o => ({
    valor: o.valor, label: o.etiqueta, badge: `estado-${o.valor}`, clave: 'estado'
  }));

  protected opcionesDecision(clave: string): OpcionFiltro[] {
    return OPCIONES_CAMINO.map(o => ({ valor: o.valor, label: o.etiqueta, badge: `estado-${o.valor}`, clave }));
  }

  protected readonly opcionesDecisionUsuario = this.opcionesDecision('decisionUsuario');
  protected readonly opcionesDecisionBrigada = this.opcionesDecision('decisionBrigada');
  protected readonly opcionesDecisionLider = this.opcionesDecision('decisionLider');
  protected readonly opcionesDecisionFinal = this.opcionesDecision('decisionFinal');

  protected readonly estadoFiltro = computed(() => this.tabla.estadosSel());
  protected readonly decisionUsuarioFiltro = computed(() => this.tabla.decisionUsuarioSel());
  protected readonly decisionBrigadaFiltro = computed(() => this.tabla.decisionBrigadaSel());
  protected readonly decisionLiderFiltro = computed(() => this.tabla.decisionLiderSel());
  protected readonly decisionFinalFiltro = computed(() => this.tabla.decisionFinalSel());
  protected readonly liderFiltro = computed(() => this.tabla.lideresSel());
  protected readonly responsableFiltro = computed(() => this.tabla.responsablesSel());
  protected readonly proyectoFiltro = computed(() => this.tabla.proyectosSel());

  protected readonly rangoHoras = computed(() => ({ min: this.tabla.horasMesMin(), max: this.tabla.horasMesMax() }));
  protected readonly rangoFechas = computed(() => ({ desde: this.tabla.desde(), hasta: this.tabla.hasta() }));

  /** Filas agrupadas por el campo elegido (sobre la página actual). */
  protected readonly grupos = computed(() => agruparGestion(this.items(), this.tabla.agruparPor()));

  protected get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize()));
  }

  // ---------------------------------------------------------------- Carga

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);

    const filtro = this.tabla.construirFiltro(this.alcance, this.page(), this.pageSize(), this.perfilService.perfil()?.documento);

    this.gestion.listar(filtro).subscribe({
      next: respuesta => {
        this.items.set(respuesta.items);
        this.total.set(respuesta.total);
        this.alCargar();
        this.cargando.set(false);
      },
      error: err => {
        this.error.set(extraerErrorApi(err).mensaje);
        this.cargando.set(false);
      }
    });

    // Las tarjetas usan el mismo corte (filtros incluidos), pero sin paginar.
    this.gestion.resumen({ ...filtro, page: 1, pageSize: 1 }).subscribe({
      next: resumen => this.resumen.set(resumen),
      error: () => this.resumen.set(null)
    });
  }

  /** Gancho para que cada pantalla limpie su selección, etc., cuando llegan los datos. */
  protected alCargar(): void {}

  /** Aplica un cambio (filtro, orden, rango o búsqueda) y vuelve a la primera página. */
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

  protected cambiarAgrupacion(campo: string): void {
    this.tabla.agruparPor.set(campo as CampoAgrupacionGestion | '');
  }

  /** Búsqueda con un retardo corto para no disparar una petición por cada tecla. */
  protected buscar(texto: string): void {
    this.busquedaTabla.set(texto);
    if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);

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
    if (pagina < 1 || pagina > this.totalPaginas) return;
    this.page.set(pagina);
    this.cargar();
  }

  // ---------------------------------------------------------------- Decisión por fila

  /** Mientras no haya decisión final (ni confirmación pendiente) se puede registrar una decisión. */
  protected puedeDecidir(fila: PropuestaGestion): boolean {
    return !fila.decisionFinal && fila.estado !== 'cerrada' && fila.estado !== 'en_seguimiento' && !fila.confirmacionPendiente;
  }

  protected menuDecisionAbierto(id: number): boolean {
    return this.paneles.estaAbierto(`decision-${id}`);
  }

  /**
   * Un número para mostrar en las columnas de estimación e impacto, o «—» si no hay valor (las columnas vacías se
   * muestran con raya, no en blanco).
   */
  protected numero(valor?: number | null): string {
    if (valor === null || valor === undefined) return '—';
    return String(Math.round(valor * 100) / 100);
  }

  /** Abre el menú de decisión de la fila en la capa de superposición (no lo recorta la tarjeta de la tabla). */
  protected alternarMenuDecision(fila: PropuestaGestion, origen: HTMLElement): void {
    const plantilla = this.plantillaMenuDecision;
    if (!plantilla) return;

    const id = `decision-${fila.id}`;
    if (this.paneles.estaAbierto(id)) {
      this.paneles.cerrar();
      return;
    }

    this.paneles.abrir(id, plantilla(), { fila }, { origen, alineacion: 'fin', ancho: 220 }, this.vista);
  }
}
