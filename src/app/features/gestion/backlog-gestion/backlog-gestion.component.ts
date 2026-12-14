import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import {
  FiltroGestion,
  FuenteGestion,
  MiembroBrigada,
  PersonaActiva,
  PropuestaGestion,
  Proyecto
} from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import {
  CAMINOS_DECISION,
  OPCIONES_CAMINO,
  OPCIONES_ESTADO,
  etiquetaCamino,
  etiquetaEstado
} from '../../../core/utils/gestion.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { FiltroMultipleComponent } from '../../../shared/components/filtro-multiple/filtro-multiple.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { SelectorPersonaComponent } from '../../../shared/components/selector-persona/selector-persona.component';

/**
 * Backlog de la brigada (tanda 3 §2.9): las respuestas del formulario leídas de Snowflake con su gestión.
 * Las acciones en bloque (responsable, proyecto, decisión de brigada) corren cada propuesta en su propia
 * transacción y el resultado dice cuáles salieron bien.
 */
@Component({
  selector: 'app-backlog-gestion',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
    BadgeEstadoComponent,
    BadgeValorComponent,
    EstadoVacioComponent,
    FiltroMultipleComponent,
    LoaderComponent,
    SelectorPersonaComponent
  ],
  templateUrl: './backlog-gestion.component.html',
  styles: [
    `
      .tabla-gestion th { white-space: nowrap; font-size: 0.78rem; }
      .tabla-gestion td { font-size: 0.85rem; vertical-align: middle; }
      .col-actividad { min-width: 16rem; max-width: 24rem; }
      th.ordenable { cursor: pointer; user-select: none; }
      .filtros .col { min-width: 10rem; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BacklogGestionComponent implements OnInit {
  private readonly gestion = inject(GestionService);
  private readonly proyectosApi = inject(ProyectoService);
  private readonly personas = inject(PersonaService);
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<PropuestaGestion[]>([]);
  protected readonly total = signal(0);
  protected readonly fuente = signal<FuenteGestion | null>(null);
  protected readonly seleccion = signal<Set<number>>(new Set());

  protected readonly miembros = signal<MiembroBrigada[]>([]);
  protected readonly proyectos = signal<Proyecto[]>([]);

  protected readonly filtro = signal<FiltroGestion>({
    alcance: 'backlog',
    page: 1,
    pageSize: 25,
    orden: 'fecha',
    direccion: 'desc'
  });
  /** Líderes elegidos en el filtro (nombre por cédula, para mostrarlos como chips). */
  protected readonly lideresFiltro = signal<{ documento: string; nombre: string }[]>([]);

  protected readonly opcionesEstado = OPCIONES_ESTADO;
  protected readonly opcionesCamino = OPCIONES_CAMINO;
  protected readonly caminosDecision = CAMINOS_DECISION;
  protected readonly etiquetaCamino = etiquetaCamino;
  protected readonly etiquetaEstado = etiquetaEstado;

  protected readonly opcionesResponsable = computed(() =>
    this.miembros().map(m => ({ valor: m.documento, etiqueta: m.nombre }))
  );
  protected readonly opcionesProyecto = computed(() =>
    this.proyectos().map(p => ({ valor: String(p.id), etiqueta: p.nombre }))
  );

  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.total() / (this.filtro().pageSize ?? 25))));
  protected readonly todasMarcadas = computed(
    () => this.items().length > 0 && this.items().every(i => this.seleccion().has(i.id))
  );

  // Acciones en bloque
  protected responsableEnBloque = '';
  protected proyectoEnBloque = '';
  protected decisionEnBloque = '';

  constructor() {
    inject(DestroyRef).onDestroy(() => this.temporizador && clearTimeout(this.temporizador));
  }

  ngOnInit(): void {
    this.personas.miembrosBrigada().subscribe({ next: r => this.miembros.set(r.items), error: () => this.miembros.set([]) });
    this.proyectosApi.listar().subscribe({ next: r => this.proyectos.set(r.items), error: () => this.proyectos.set([]) });
    this.cargar();
  }

  // ---------------------------------------------------------------- lectura

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.gestion.listar(this.filtro()).subscribe({
      next: respuesta => {
        this.items.set(respuesta.items);
        this.total.set(respuesta.total);
        this.fuente.set(respuesta.fuente ?? null);
        this.seleccion.set(new Set());
        this.cargando.set(false);
      },
      error: err => {
        this.error.set(extraerErrorApi(err).mensaje);
        this.cargando.set(false);
      }
    });
  }

  protected cambiar(parcial: Partial<FiltroGestion>): void {
    this.filtro.update(f => ({ ...f, ...parcial, page: parcial.page ?? 1 }));
    this.cargar();
  }

  protected buscar(texto: string): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.cambiar({ busqueda: texto.trim() || undefined }), 350);
  }

  protected soloSinGestionar(marcado: boolean): void {
    this.cambiar({ sinGestionar: marcado ? true : null });
  }

  protected agregarLider(persona: PersonaActiva): void {
    if (this.lideresFiltro().some(l => l.documento === persona.documento)) return;
    this.lideresFiltro.update(l => [...l, { documento: persona.documento, nombre: persona.nombre }]);
    this.cambiar({ lider: this.lideresFiltro().map(l => l.documento) });
  }

  protected quitarLider(documento: string): void {
    this.lideresFiltro.update(l => l.filter(x => x.documento !== documento));
    this.cambiar({ lider: this.lideresFiltro().map(l => l.documento) });
  }

  protected limpiarFiltros(): void {
    this.lideresFiltro.set([]);
    this.filtro.set({ alcance: 'backlog', page: 1, pageSize: 25, orden: 'fecha', direccion: 'desc' });
    this.cargar();
  }

  protected hayFiltros(): boolean {
    const f = this.filtro();
    return !!(
      f.busqueda || f.estado?.length || f.decisionUsuario?.length || f.decisionBrigada?.length ||
      f.decisionLider?.length || f.decisionFinal?.length || f.lider?.length || f.responsable?.length ||
      f.proyecto?.length || f.sinGestionar || f.desde || f.hasta
    );
  }

  protected ordenarPor(columna: string): void {
    const f = this.filtro();
    const direccion = f.orden === columna && f.direccion === 'asc' ? 'desc' : 'asc';
    this.cambiar({ orden: columna, direccion });
  }

  protected iconoOrden(columna: string): string {
    const f = this.filtro();
    if (f.orden !== columna) return 'bi-arrow-down-up text-muted';
    return f.direccion === 'asc' ? 'bi-sort-up' : 'bi-sort-down';
  }

  protected irA(pagina: number): void {
    this.filtro.update(f => ({ ...f, page: Math.min(Math.max(1, pagina), this.paginas()) }));
    this.cargar();
  }

  protected textos(valores: number[] | undefined): string[] {
    return (valores ?? []).map(String);
  }

  protected numeros(valores: string[] | undefined): number[] {
    return (valores ?? []).map(Number);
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

  // ---------------------------------------------------------------- selección

  protected alternarFila(id: number): void {
    this.seleccion.update(actual => {
      const nueva = new Set(actual);
      if (!nueva.delete(id)) nueva.add(id);
      return nueva;
    });
  }

  protected alternarTodas(marcar: boolean): void {
    this.seleccion.set(marcar ? new Set(this.items().map(i => i.id)) : new Set());
  }

  protected puedeDecidir(fila: PropuestaGestion): boolean {
    return !fila.decisionFinal && fila.estado !== 'cerrada' && !fila.confirmacionPendiente;
  }

  // ---------------------------------------------------------------- acciones

  /** Decisión de la brigada sobre una sola propuesta, desde la tabla. */
  protected decidir(fila: PropuestaGestion, camino: string): void {
    if (!camino) return;
    this.gestion.decisionBrigada(fila.id, camino).subscribe({
      next: () => this.cargar(),
      error: err => {
        this.cargar();
        void Swal.fire({ icon: 'error', title: 'No se pudo registrar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  protected asignarResponsable(): void {
    if (!this.responsableEnBloque) return;
    const miembro = this.miembros().find(m => m.documento === this.responsableEnBloque);
    this.confirmarYEnviar(
      `¿Asignar a ${miembro?.nombre ?? 'el miembro'} como responsable de ${this.seleccion().size} propuesta(s)?`,
      'responsable',
      { documento: this.responsableEnBloque },
      () => (this.responsableEnBloque = '')
    );
  }

  protected asociarProyecto(): void {
    if (!this.proyectoEnBloque) return;
    const proyecto = this.proyectos().find(p => String(p.id) === this.proyectoEnBloque);
    this.confirmarYEnviar(
      `¿Asociar el proyecto «${proyecto?.nombre ?? ''}» a ${this.seleccion().size} propuesta(s)? Un proyecto organizacional con líder cambia el líder de cada una.`,
      'proyectos',
      { idsProyecto: [Number(this.proyectoEnBloque)] },
      () => (this.proyectoEnBloque = '')
    );
  }

  protected decidirEnBloque(): void {
    if (!this.decisionEnBloque) return;
    this.confirmarYEnviar(
      `¿Registrar la decisión de la brigada «${etiquetaCamino(this.decisionEnBloque)}» en ${this.seleccion().size} propuesta(s)?`,
      'decision-brigada',
      { camino: this.decisionEnBloque },
      () => (this.decisionEnBloque = '')
    );
  }

  private confirmarYEnviar(
    pregunta: string,
    accion: 'responsable' | 'proyectos' | 'decision-brigada',
    datos: { documento?: string; camino?: string; idsProyecto?: number[] },
    alTerminar: () => void
  ): void {
    void Swal.fire({
      icon: 'question',
      title: 'Confirmar acción en bloque',
      text: pregunta,
      showCancelButton: true,
      confirmButtonText: 'Aplicar',
      cancelButtonText: 'Cancelar'
    }).then(respuesta => {
      if (!respuesta.isConfirmed) return;

      this.cargando.set(true);
      this.gestion.enBloque(accion, { ids: [...this.seleccion()], ...datos }).subscribe({
        next: ({ resultados }) => {
          alTerminar();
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
    });
  }

  private escapar(texto: string): string {
    return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
