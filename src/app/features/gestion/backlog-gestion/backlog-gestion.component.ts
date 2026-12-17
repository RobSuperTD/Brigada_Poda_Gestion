import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, TemplateRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import { MiembroBrigada, PropuestaGestion, Proyecto } from '../../../core/models/gestion.model';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { TablaGestionService } from '../../../core/services/tabla-gestion.service';
import { CampoAgrupacionGestion } from '../../../core/utils/agrupacion-gestion.util';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { ColumnaTablaComponent, OpcionFiltro } from '../../../shared/components/columna-tabla/columna-tabla.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { ModalConfirmacionComponent } from '../../../shared/components/modal-confirmacion/modal-confirmacion.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { SelectorPersonaComponent } from '../../../shared/components/selector-persona/selector-persona.component';
import { SelectorProyectoComponent } from '../../../shared/components/selector-proyecto/selector-proyecto.component';
import { TarjetaEstadisticaComponent } from '../../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';
import { TablaGestionBase } from '../tabla-gestion.base';

type AccionMasiva = 'responsable' | 'proyecto' | 'decision';

/**
 * Backlog de la brigada (tanda 3 §2.9): las respuestas del formulario leídas de Snowflake con su gestión.
 * Mismo patrón de tabla que el backlog del flujo anterior: tarjetas de estadísticas, búsqueda y agrupación en la
 * cabecera, filtros y orden en cada encabezado de columna, acciones fijas a la derecha y acciones en bloque que
 * piden confirmación (cada propuesta va en su propia transacción y el resultado dice cuáles salieron bien).
 */
@Component({
  selector: 'app-backlog-gestion',
  providers: [TablaGestionService],
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    BadgeEstadoComponent,
    BadgeValorComponent,
    ColumnaTablaComponent,
    EstadoVacioComponent,
    LoaderComponent,
    ModalComponent,
    ModalConfirmacionComponent,
    SelectorPersonaComponent,
    SelectorProyectoComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './backlog-gestion.component.html',
  styles: [
    `
      td a { color: var(--primary-700); text-decoration: none; }
      td a:hover { text-decoration: underline; }
      .w-px { width: 1%; white-space: nowrap; }
      .fila-seleccionada { background: var(--primary-50); }
      .barra-masiva { background: var(--primary-50); border: 1px solid var(--primary-100); border-radius: 8px; padding: 0.6rem 0.9rem; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BacklogGestionComponent extends TablaGestionBase implements OnInit {
  private readonly proyectosApi = inject(ProyectoService);
  private readonly personas = inject(PersonaService);

  protected readonly alcance = 'backlog' as const;
  protected readonly camposAgrupacion: CampoAgrupacionGestion[] = [
    'autor', 'estado', 'decisionusuario', 'decisionbrigada', 'decisionlider', 'decisionfinal', 'lider', 'responsable'
  ];
  protected override readonly plantillaMenuDecision = viewChild.required<TemplateRef<unknown>>('menuDecision');

  protected readonly miembros = signal<MiembroBrigada[]>([]);
  protected readonly proyectos = signal<Proyecto[]>([]);
  protected readonly lideres = signal<{ valor: string; etiqueta: string }[]>([]);
  protected readonly seleccionadas = signal<number[]>([]);

  protected readonly opcionesLider = computed<OpcionFiltro[]>(() =>
    this.lideres().map(l => ({ valor: l.valor, label: l.etiqueta, clave: 'lider' }))
  );
  protected readonly opcionesResponsable = computed<OpcionFiltro[]>(() =>
    this.miembros().map(m => ({ valor: m.documento, label: m.nombre, clave: 'responsable' }))
  );
  protected readonly opcionesProyecto = computed<OpcionFiltro[]>(() =>
    this.proyectos().map(p => ({ valor: p.id, label: p.nombre, clave: 'proyecto' }))
  );

  /** El interruptor solo sirve si el usuario es miembro de la brigada: si no, el filtro no devolvería nada. */
  protected readonly puedeFiltrarPorResponsable = computed(() => {
    const documento = this.perfilService.perfil()?.documento;
    return !!documento && this.miembros().some(m => m.documento === documento);
  });
  protected readonly soloMisResponsables = this.tabla.soloMisResponsables;

  protected readonly indicadores = computed(() => {
    const r = this.resumen();
    return [
      { titulo: 'Propuestas', valor: r?.total ?? this.total(), icono: 'bi-clipboard-data', variante: 'primary' as const },
      { titulo: 'Nuevas', valor: r?.porEstado?.['nueva'] ?? 0, icono: 'bi-inbox', variante: 'secondary' as const },
      { titulo: 'En revisión', valor: r?.porEstado?.['en_revision'] ?? 0, icono: 'bi-search', variante: 'info' as const },
      { titulo: 'En proceso', valor: r?.porEstado?.['en_proceso'] ?? 0, icono: 'bi-hourglass-split', variante: 'warning' as const },
      { titulo: 'En seguimiento', valor: r?.porEstado?.['en_seguimiento'] ?? 0, icono: 'bi-calendar-check', variante: 'info' as const },
      { titulo: 'Cerradas', valor: r?.porEstado?.['cerrada'] ?? 0, icono: 'bi-check2-circle', variante: 'success' as const },
      { titulo: 'Por reasignar', valor: r?.porReasignar ?? 0, icono: 'bi-person-x', variante: 'warning' as const },
      { titulo: 'Horas/mes', valor: r?.horasMesTotal ?? 0, icono: 'bi-clock-history', variante: 'info' as const }
    ];
  });

  // Acciones en bloque (modal de confirmación)
  protected readonly accionMasiva = signal<AccionMasiva | null>(null);
  protected responsableMasivo: string | null = null;
  protected proyectoMasivo: number | null = null;
  protected decisionMasiva: string | null = null;

  ngOnInit(): void {
    this.personas.miembrosBrigada().subscribe({ next: r => this.miembros.set(r.items), error: () => this.miembros.set([]) });
    this.proyectosApi.listar().subscribe({ next: r => this.proyectos.set(r.items), error: () => this.proyectos.set([]) });
    this.gestion.opcionesFiltro().subscribe({ next: r => this.lideres.set(r.lideres), error: () => this.lideres.set([]) });
    this.cargar();
  }

  protected override alCargar(): void {
    this.seleccionadas.set([]);
    this.ultimaClicada = null;
  }

  protected cambiarSoloMisResponsables(valor: boolean): void {
    this.tabla.soloMisResponsables.set(valor);
    this.aplicarFiltros();
  }

  protected refrescar(): void {
    this.cargando.set(true);
    this.gestion.refrescar().subscribe({
      next: r => {
        if (r.fichasHuerfanas > 0) {
          void Swal.fire({
            icon: 'info',
            title: 'Fuente actualizada',
            text: `Hay ${r.fichasHuerfanas} propuesta(s) gestionadas cuya respuesta ya no aparece en el formulario. Se conservan.`
          });
        }
        this.cargar();
      },
      error: err => {
        this.cargando.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo actualizar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  // ---------------------------------------------------------------- Selección

  /** La última fila marcada o desmarcada con un clic: es el extremo desde el que se amplía el rango con Shift. */
  private ultimaClicada: number | null = null;

  /** Las filas como se ven en la tabla (agrupadas, si hay agrupación), que es el orden en el que Shift selecciona el rango. */
  private filasVisibles(): number[] {
    const grupos = this.grupos();
    return (grupos.length > 0 ? grupos.flatMap(g => g.filas) : this.items()).map(p => p.id);
  }

  /**
   * Marca o desmarca una fila. Con <b>Shift</b> aplica lo mismo a todas las filas entre la última clicada y esta (como en
   * una lista de correos): si la casilla queda marcada, las selecciona; si queda desmarcada, las deselecciona.
   */
  protected alClicSeleccion(evento: MouseEvent, id: number): void {
    const marcada = (evento.target as HTMLInputElement).checked;
    const ancla = this.ultimaClicada;
    this.ultimaClicada = id;

    if (evento.shiftKey && ancla !== null && ancla !== id) {
      const visibles = this.filasVisibles();
      const desde = visibles.indexOf(ancla);
      const hasta = visibles.indexOf(id);
      if (desde >= 0 && hasta >= 0) {
        const rango = visibles.slice(Math.min(desde, hasta), Math.max(desde, hasta) + 1);
        this.seleccionadas.update(actual => (marcada
          ? [...actual, ...rango.filter(i => !actual.includes(i))]
          : actual.filter(i => !rango.includes(i))));
        return;
      }
    }

    this.seleccionadas.update(actual => (marcada ? (actual.includes(id) ? actual : [...actual, id]) : actual.filter(i => i !== id)));
  }

  protected estaSeleccionada(id: number): boolean {
    return this.seleccionadas().includes(id);
  }

  protected seleccionarTodas(): void {
    const ids = this.items().map(p => p.id);
    this.seleccionadas.set(this.seleccionadas().length === ids.length ? [] : ids);
  }

  // ---------------------------------------------------------------- Decisión por fila

  /** La decisión de una fila que espera confirmación (se muestra en un modal). */
  protected readonly decisionPendiente = signal<{ fila: PropuestaGestion; camino: string } | null>(null);

  protected decidir(fila: PropuestaGestion, camino: string): void {
    this.paneles.cerrar();
    this.decisionPendiente.set({ fila, camino });
  }

  protected cancelarDecision(): void {
    this.decisionPendiente.set(null);
  }

  protected confirmarDecision(): void {
    const pendiente = this.decisionPendiente();
    this.decisionPendiente.set(null);
    if (!pendiente) return;

    const { fila, camino } = pendiente;
    this.cargando.set(true);
    this.gestion.decisionBrigada(fila.id, camino).subscribe({
      next: () => this.cargar(),
      error: err => {
        this.cargar();
        void Swal.fire({ icon: 'error', title: 'No se pudo registrar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  // ---------------------------------------------------------------- Acciones en bloque

  protected abrirAccionMasiva(accion: AccionMasiva): void {
    this.responsableMasivo = null;
    this.proyectoMasivo = null;
    this.decisionMasiva = null;
    this.accionMasiva.set(accion);
  }

  protected cerrarAccionMasiva(): void {
    this.accionMasiva.set(null);
  }

  protected get accionMasivaLista(): boolean {
    switch (this.accionMasiva()) {
      case 'responsable': return !!this.responsableMasivo;
      case 'proyecto': return this.proyectoMasivo !== null;
      case 'decision': return !!this.decisionMasiva;
      default: return false;
    }
  }

  /** Aplica la acción en bloque (el modal ya explicó que se aplica a todas las seleccionadas). */
  protected aplicarAccionMasiva(): void {
    const accion = this.accionMasiva();
    if (!accion || !this.accionMasivaLista) return;

    const ids = [...this.seleccionadas()];
    const peticion =
      accion === 'responsable' ? this.gestion.enBloque('responsable', { ids, documento: this.responsableMasivo! })
      : accion === 'proyecto' ? this.gestion.enBloque('proyecto', { ids, idProyecto: this.proyectoMasivo! })
      : this.gestion.enBloque('decision-brigada', { ids, camino: this.decisionMasiva! });

    this.accionMasiva.set(null);
    this.cargando.set(true);
    peticion.subscribe({
      next: ({ resultados }) => {
        this.cargar();
        const fallidas = resultados.filter(r => !r.ok);
        if (fallidas.length > 0) {
          void Swal.fire({
            icon: 'warning',
            title: `${resultados.length - fallidas.length} de ${resultados.length} aplicadas`,
            html: fallidas.map(f => `#${f.id}: ${this.escapar(f.mensaje ?? f.codigo ?? 'error')}`).join('<br>')
          });
        }
      },
      error: err => {
        this.cargando.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo aplicar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  private escapar(texto: string): string {
    return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
