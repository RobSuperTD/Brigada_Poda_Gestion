import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import Swal from 'sweetalert2';

import { PersonaActiva, Proyecto, ResultadoEnBloque, TipoProyecto } from '../../../core/models/gestion.model';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { SelectorPersonaComponent } from '../../../shared/components/selector-persona/selector-persona.component';

/**
 * Configuración → Proyectos (tanda 3 §2.6). A la izquierda los tipos de proyecto: al elegir uno, a la derecha se
 * listan sus proyectos. Crear un tipo (botón «Nuevo tipo de proyecto» bajo la lista) y crear o editar un proyecto se hacen en modales.
 * Los tipos base no se inactivan; inactivar un proyecto no lo desasocia de las propuestas que ya lo tienen.
 */
@Component({
  selector: 'app-proyectos',
  imports: [FormsModule, EstadoVacioComponent, LoaderComponent, ModalComponent, SelectorPersonaComponent],
  templateUrl: './proyectos.component.html',
  styles: [
    `
      .tipo-item { cursor: pointer; }
      .tipo-item.activo { background: var(--primary-50); border-left: 3px solid var(--primary-500); font-weight: 600; }
      .tipo-item .acciones-tipo { opacity: 0; transition: opacity 0.15s; }
      .tipo-item:hover .acciones-tipo, .tipo-item:focus-within .acciones-tipo, .tipo-item.activo .acciones-tipo { opacity: 1; }
      .w-px { width: 1%; white-space: nowrap; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProyectosComponent implements OnInit {
  private readonly api = inject(ProyectoService);
  private readonly personas = inject(PersonaService);

  protected readonly cargando = signal(true);

  /** Hay un guardado o una baja en curso (crear, renombrar o inactivar): se ve el loader y no se repite la acción. */
  protected readonly guardando = signal(false);
  protected readonly ocupado = computed(() => this.cargando() || this.guardando());
  protected readonly tipos = signal<TipoProyecto[]>([]);
  protected readonly proyectos = signal<Proyecto[]>([]);
  protected readonly incluirInactivos = signal(false);
  protected readonly tipoElegido = signal<number | null>(null);

  protected readonly tiposVisibles = computed(() => this.tipos().filter(t => t.activo || this.incluirInactivos()));
  protected readonly tiposActivos = computed(() => this.tipos().filter(t => t.activo));
  protected readonly tipoActual = computed(() => this.tipos().find(t => t.id === this.tipoElegido()) ?? null);
  protected readonly proyectosDelTipo = computed(() => this.proyectos().filter(p => p.idTipoProyecto === this.tipoElegido()));

  /** Los proyectos activos del tipo elegido: los únicos que se pueden mover (R-PRY-06). */
  protected readonly proyectosActivos = computed(() => this.proyectosDelTipo().filter(p => p.activo));

  /** Proyectos marcados para mover en bloque. */
  protected readonly seleccionados = signal<number[]>([]);

  /**
   * El modal de «Mover»: los proyectos a mover y, cuando ya se movieron, el resultado (los que salieron bien y los
   * que fallaron, con su mensaje).
   */
  protected readonly modalMover = signal<{ proyectos: Proyecto[]; tipoOrigen: TipoProyecto | null; resultados: ResultadoEnBloque[] | null } | null>(null);

  /** El tipo de destino elegido en el modal (distinto del de los proyectos que se mueven). */
  protected idTipoDestino: number | null = null;

  /**
   * Aviso «EN_USO»: el tipo tiene proyectos activos y no se puede inactivar hasta moverlos. El aviso ofrece
   * «Mover proyectos…» con todos los proyectos activos del tipo preseleccionados.
   */
  protected readonly avisoEnUso = signal<{ tipo: TipoProyecto; mensaje: string } | null>(null);

  /** Lista de líderes (R-LID-04): se carga completa una vez y el selector la filtra en el navegador. */
  protected readonly lideres = signal<PersonaActiva[]>([]);
  protected readonly errorLideres = signal<string | null>(null);

  /** Cantidad de proyectos activos por tipo (para el contador de cada tipo). */
  protected readonly conteoPorTipo = computed(() => {
    const conteo = new Map<number, number>();
    for (const p of this.proyectos().filter(x => x.activo)) conteo.set(p.idTipoProyecto, (conteo.get(p.idTipoProyecto) ?? 0) + 1);
    return conteo;
  });

  // Modal de tipo
  protected readonly modalTipo = signal<{ editando: TipoProyecto | null } | null>(null);
  protected tipoNombre = '';

  // Modal de proyecto
  protected readonly modalProyecto = signal<{ editando: Proyecto | null } | null>(null);
  protected nombre = '';
  protected idTipo: number | null = null;
  protected lider: { documento: string; nombre: string; tieneCorreo: boolean } | null = null;
  protected readonly selector = viewChild(SelectorPersonaComponent);

  ngOnInit(): void {
    this.cargarLideres();
    this.recargar();
  }

  /** La lista de líderes se carga una sola vez por pantalla (R-LID-04). */
  private cargarLideres(): void {
    this.personas.lideres().subscribe({
      next: r => {
        this.lideres.set(r.items);
        this.errorLideres.set(null);
      },
      error: err => {
        this.lideres.set([]);
        this.errorLideres.set(extraerErrorApi(err).mensaje);
      }
    });
  }

  protected recargar(): void {
    this.cargando.set(true);
    this.seleccionados.set([]);
    this.api.tipos(true).subscribe({
      next: r => {
        this.tipos.set(r.items);
        const vigente = r.items.find(t => t.id === this.tipoElegido());
        if (!vigente) this.tipoElegido.set(r.items.find(t => t.activo)?.id ?? null);
      },
      error: err => this.fallo('No se pudieron cargar los tipos', err)
    });
    this.api.listar(this.incluirInactivos()).subscribe({
      next: r => {
        this.proyectos.set(r.items);
        this.cargando.set(false);
      },
      error: err => {
        this.cargando.set(false);
        this.fallo('No se pudo cargar', err);
      }
    });
  }

  protected alternarInactivos(valor: boolean): void {
    this.incluirInactivos.set(valor);
    this.recargar();
  }

  // ---------------------------------------------------------------- selección para mover

  protected estaSeleccionado(id: number): boolean {
    return this.seleccionados().includes(id);
  }

  protected alternarSeleccion(id: number, marcado: boolean): void {
    this.seleccionados.update(actual =>
      marcado ? (actual.includes(id) ? actual : [...actual, id]) : actual.filter(i => i !== id)
    );
  }

  /** Marca (o desmarca) todos los proyectos activos del tipo. */
  protected seleccionarTodos(): void {
    const ids = this.proyectosActivos().map(p => p.id);
    this.seleccionados.set(this.seleccionados().length === ids.length ? [] : ids);
  }

  /** Si están marcados todos los proyectos activos del tipo. */
  protected get todosSeleccionados(): boolean {
    const ids = this.proyectosActivos().map(p => p.id);
    return ids.length > 0 && this.seleccionados().length === ids.length;
  }

  protected elegirTipo(id: number): void {
    this.tipoElegido.set(id);
    this.seleccionados.set([]);
    this.avisoEnUso.set(null);
  }

  // ---------------------------------------------------------------- tipos

  protected abrirModalTipo(editando: TipoProyecto | null = null): void {
    this.tipoNombre = editando?.label ?? '';
    this.modalTipo.set({ editando });
  }

  protected cerrarModalTipo(): void {
    this.modalTipo.set(null);
  }

  protected guardarTipo(): void {
    const modal = this.modalTipo();
    if (!modal || !this.tipoNombre.trim()) return;

    const nombre = this.tipoNombre.trim();
    if (modal.editando) {
      this.ejecutar(this.api.renombrarTipo(modal.editando.id, nombre), 'No se pudo renombrar el tipo', () => {
        this.cerrarModalTipo();
        this.recargar();
      });
      return;
    }

    this.ejecutar(this.api.crearTipo(nombre), 'No se pudo crear el tipo', creado => {
      this.cerrarModalTipo();
      this.tipoElegido.set(creado.id);
      this.recargar();
    });
  }

  /**
   * Inactiva un tipo. Si tiene proyectos activos, el backend responde `409 EN_USO`: el aviso ofrece moverlos
   * (R-PRY-06) en lugar de dejar a la brigada sin salida.
   */
  protected inactivarTipo(tipo: TipoProyecto): void {
    this.confirmarInactivar(`¿Inactivar el tipo «${tipo.label}»?`, () => {
      if (this.guardando()) return;

      this.guardando.set(true);
      this.api.inactivarTipo(tipo.id).pipe(finalize(() => this.guardando.set(false))).subscribe({
        next: () => this.recargar(),
        error: err => {
          const error = extraerErrorApi(err);
          if (error.codigo === 'EN_USO') {
            this.avisoEnUso.set({ tipo, mensaje: error.mensaje });
            return;
          }

          this.fallo('No se pudo inactivar', err);
        }
      });
    });
  }

  // ---------------------------------------------------------------- proyectos

  protected abrirModalProyecto(editando: Proyecto | null = null): void {
    this.nombre = editando?.nombre ?? '';
    this.idTipo = editando?.idTipoProyecto ?? this.tipoElegido();
    // Al editar, el líder actual se conserva: no hay que volver a elegirlo.
    const enLista = this.lideres().find(l => l.documento === editando?.documentoLider);
    this.lider = editando?.documentoLider
      ? {
          documento: editando.documentoLider,
          nombre: enLista?.nombre ?? editando.nombreLider ?? editando.documentoLider,
          tieneCorreo: enLista?.tieneCorreo ?? true
        }
      : null;
    this.modalProyecto.set({ editando });
  }

  protected cerrarModalProyecto(): void {
    this.modalProyecto.set(null);
  }

  protected elegirLider(persona: PersonaActiva): void {
    this.lider = { documento: persona.documento, nombre: persona.nombre, tieneCorreo: persona.tieneCorreo };
  }

  protected guardarProyecto(): void {
    const modal = this.modalProyecto();
    if (!modal) return;

    if (!this.nombre.trim() || !this.idTipo || !this.lider) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'El nombre, el tipo y el líder responsable son obligatorios.' });
      return;
    }

    const payload = { nombre: this.nombre.trim(), idTipoProyecto: this.idTipo, documentoLider: this.lider.documento };
    const peticion = modal.editando ? this.api.actualizar(modal.editando.id, payload) : this.api.crear(payload);
    this.ejecutar(peticion, 'No se pudo guardar el proyecto', () => {
      this.tipoElegido.set(this.idTipo);
      this.cerrarModalProyecto();
      this.recargar();
    });
  }

  protected inactivar(proyecto: Proyecto): void {
    this.confirmarInactivar(
      `¿Inactivar el proyecto «${proyecto.nombre}»? Seguirá asociado a la propuesta que ya lo tiene.`,
      () => this.ejecutar(this.api.inactivar(proyecto.id), 'No se pudo inactivar', () => this.recargar())
    );
  }

  // ---------------------------------------------------------------- mover de tipo (R-PRY-06)

  /** Abre el modal para mover un proyecto (botón «Mover» de la fila). */
  protected abrirMover(proyecto: Proyecto): void {
    this.idTipoDestino = null;
    this.modalMover.set({
      proyectos: [proyecto],
      tipoOrigen: this.tipoDe(proyecto.idTipoProyecto),
      resultados: null
    });
  }

  /** Abre el modal para mover los proyectos marcados (botón «Mover seleccionados»). */
  protected abrirMoverSeleccionados(): void {
    const ids = this.seleccionados();
    const proyectos = this.proyectosActivos().filter(p => ids.includes(p.id));
    if (proyectos.length === 0) return;

    this.idTipoDestino = null;
    this.modalMover.set({
      proyectos,
      tipoOrigen: this.tipoDe(proyectos[0].idTipoProyecto),
      resultados: null
    });
  }

  /**
   * Abre el modal con TODOS los proyectos activos del tipo preseleccionados: lo usa el aviso «EN_USO» (el tipo
   * tiene proyectos activos y hay que moverlos antes de inactivarlo).
   */
  protected abrirMoverTodosDelTipo(tipo: TipoProyecto): void {
    const proyectos = this.proyectos().filter(p => p.activo && p.idTipoProyecto === tipo.id);

    this.idTipoDestino = null;
    this.modalMover.set({ proyectos, tipoOrigen: tipo, resultados: null });
    this.avisoEnUso.set(null);
  }

  protected cerrarModalMover(): void {
    this.modalMover.set(null);
    this.idTipoDestino = null;
  }

  /** El tipo de un proyecto (para saber de dónde se mueve). */
  private tipoDe(idTipoProyecto: number): TipoProyecto | null {
    return this.tipos().find(t => t.id === idTipoProyecto) ?? null;
  }

  /** Los tipos de destino: los activos, menos el de los proyectos que se van a mover (los base también valen). */
  protected readonly tiposDestino = computed(() => {
    const origen = this.modalMover()?.tipoOrigen?.id ?? null;
    return this.tiposActivos().filter(t => t.id !== origen);
  });

  /** El modal se puede confirmar cuando hay un destino elegido (siempre distinto del actual). */
  protected get puedeMover(): boolean {
    const modal = this.modalMover();
    if (!modal || modal.resultados) return false;
    if (!this.idTipoDestino) return false;
    return this.idTipoDestino !== modal.tipoOrigen?.id;
  }

  /** Mueve los proyectos del modal al tipo elegido y muestra el resultado (los que salieron y los que fallaron). */
  protected mover(): void {
    const modal = this.modalMover();
    if (!modal || !this.puedeMover || !this.idTipoDestino) return;

    const ids = modal.proyectos.map(p => p.id);
    const idTipoProyecto = this.idTipoDestino;

    this.guardando.set(true);
    this.api.moverTipo(ids, idTipoProyecto).pipe(finalize(() => this.guardando.set(false))).subscribe({
      next: respuesta => {
        this.modalMover.set({ ...modal, resultados: respuesta.resultados });
        this.seleccionados.set([]);
        this.recargar();
      },
      error: err => this.fallo('No se pudieron mover los proyectos', err)
    });
  }

  /** El tipo de destino elegido (para nombrarlo en el resumen del resultado). */
  protected tipoDestino(): TipoProyecto | null {
    return this.tipos().find(t => t.id === this.idTipoDestino) ?? null;
  }

  /** El nombre de un proyecto por su id (para el resumen del resultado). */
  protected nombreDe(id: number): string {
    return this.proyectos().find(p => p.id === id)?.nombre ?? `#${id}`;
  }

  /** Los proyectos que se movieron bien y los que fallaron (con su mensaje). */
  protected movidos(resultados: ResultadoEnBloque[]): ResultadoEnBloque[] {
    return resultados.filter(r => r.ok);
  }

  protected fallidos(resultados: ResultadoEnBloque[]): ResultadoEnBloque[] {
    return resultados.filter(r => !r.ok);
  }

  /** El texto de un fallo: el mensaje de la API o su código. */
  protected motivoFallo(resultado: ResultadoEnBloque): string {
    return resultado.mensaje ?? resultado.codigo ?? 'No se pudo mover';
  }

  /** Corre una escritura mostrando el loader y sin permitir repetirla mientras dura. */
  private ejecutar<T>(peticion: Observable<T>, tituloError: string, alExito: (resultado: T) => void): void {
    if (this.guardando()) return;

    this.guardando.set(true);
    peticion.pipe(finalize(() => this.guardando.set(false))).subscribe({
      next: alExito,
      error: err => this.fallo(tituloError, err)
    });
  }

  private confirmarInactivar(texto: string, accion: () => void): void {
    void Swal.fire({
      icon: 'question', title: 'Confirmar', text: texto, showCancelButton: true,
      confirmButtonText: 'Inactivar', cancelButtonText: 'Cancelar'
    }).then(r => r.isConfirmed && accion());
  }

  private fallo(titulo: string, err: unknown): void {
    void Swal.fire({ icon: 'error', title: titulo, text: extraerErrorApi(err).mensaje });
  }
}
