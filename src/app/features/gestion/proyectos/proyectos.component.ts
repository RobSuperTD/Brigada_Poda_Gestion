import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';

import { PersonaActiva, Proyecto, TipoProyecto } from '../../../core/models/gestion.model';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { SelectorPersonaComponent } from '../../../shared/components/selector-persona/selector-persona.component';

/**
 * Configuración → Proyectos (tanda 3 §2.6). A la izquierda los tipos de proyecto: al elegir uno, a la derecha se
 * listan sus proyectos. Crear un tipo (icono «+» bajo la lista) y crear o editar un proyecto se hacen en modales.
 * Los tipos base no se inactivan; inactivar un proyecto no lo desasocia de las propuestas que ya lo tienen.
 */
@Component({
  selector: 'app-proyectos',
  imports: [FormsModule, EstadoVacioComponent, LoaderComponent, SelectorPersonaComponent],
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

  protected readonly cargando = signal(true);
  protected readonly tipos = signal<TipoProyecto[]>([]);
  protected readonly proyectos = signal<Proyecto[]>([]);
  protected readonly incluirInactivos = signal(false);
  protected readonly tipoElegido = signal<number | null>(null);

  protected readonly tiposVisibles = computed(() => this.tipos().filter(t => t.activo || this.incluirInactivos()));
  protected readonly tiposActivos = computed(() => this.tipos().filter(t => t.activo));
  protected readonly tipoActual = computed(() => this.tipos().find(t => t.id === this.tipoElegido()) ?? null);
  protected readonly proyectosDelTipo = computed(() => this.proyectos().filter(p => p.idTipoProyecto === this.tipoElegido()));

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
    this.recargar();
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
      this.api.renombrarTipo(modal.editando.id, nombre).subscribe({
        next: () => {
          this.cerrarModalTipo();
          this.recargar();
        },
        error: err => this.fallo('No se pudo renombrar el tipo', err)
      });
      return;
    }

    this.api.crearTipo(nombre).subscribe({
      next: creado => {
        this.cerrarModalTipo();
        this.tipoElegido.set(creado.id);
        this.recargar();
      },
      error: err => this.fallo('No se pudo crear el tipo', err)
    });
  }

  protected inactivarTipo(tipo: TipoProyecto): void {
    this.confirmarInactivar(`¿Inactivar el tipo «${tipo.label}»?`, () =>
      this.api.inactivarTipo(tipo.id).subscribe({ next: () => this.recargar(), error: err => this.fallo('No se pudo inactivar', err) })
    );
  }

  // ---------------------------------------------------------------- proyectos

  protected abrirModalProyecto(editando: Proyecto | null = null): void {
    this.nombre = editando?.nombre ?? '';
    this.idTipo = editando?.idTipoProyecto ?? this.tipoElegido();
    this.lider = editando?.documentoLider
      ? { documento: editando.documentoLider, nombre: editando.nombreLider ?? editando.documentoLider, tieneCorreo: true }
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
    peticion.subscribe({
      next: () => {
        this.tipoElegido.set(this.idTipo);
        this.cerrarModalProyecto();
        this.recargar();
      },
      error: err => this.fallo('No se pudo guardar el proyecto', err)
    });
  }

  protected inactivar(proyecto: Proyecto): void {
    this.confirmarInactivar(
      `¿Inactivar el proyecto «${proyecto.nombre}»? Seguirá asociado a la propuesta que ya lo tiene.`,
      () => this.api.inactivar(proyecto.id).subscribe({ next: () => this.recargar(), error: err => this.fallo('No se pudo inactivar', err) })
    );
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
