import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import Swal from 'sweetalert2';

import { PersonaActiva, Proyecto, TipoProyecto } from '../../../core/models/gestion.model';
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

  protected elegirTipo(id: number): void {
    this.tipoElegido.set(id);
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

  protected inactivarTipo(tipo: TipoProyecto): void {
    this.confirmarInactivar(`¿Inactivar el tipo «${tipo.label}»?`, () =>
      this.ejecutar(this.api.inactivarTipo(tipo.id), 'No se pudo inactivar', () => this.recargar())
    );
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
