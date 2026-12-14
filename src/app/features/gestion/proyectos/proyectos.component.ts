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
 * Configuración → Proyectos (tanda 3 §2.6): tipos de proyecto (los semilla no se inactivan) y proyectos con su
 * líder responsable. Inactivar no desasocia el proyecto de las propuestas existentes.
 */
@Component({
  selector: 'app-proyectos',
  imports: [FormsModule, EstadoVacioComponent, LoaderComponent, SelectorPersonaComponent],
  templateUrl: './proyectos.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProyectosComponent implements OnInit {
  private readonly api = inject(ProyectoService);

  protected readonly cargando = signal(true);
  protected readonly tipos = signal<TipoProyecto[]>([]);
  protected readonly proyectos = signal<Proyecto[]>([]);
  protected readonly incluirInactivos = signal(false);
  protected readonly editando = signal<Proyecto | null>(null);
  protected readonly selector = viewChild(SelectorPersonaComponent);

  protected readonly tiposActivos = computed(() => this.tipos().filter(t => t.activo));

  // Formulario de tipo
  protected nuevoTipo = '';

  // Formulario de proyecto
  protected nombre = '';
  protected idTipo: number | null = null;
  protected lider: { documento: string; nombre: string; tieneCorreo: boolean } | null = null;

  ngOnInit(): void {
    this.recargar();
  }

  protected recargar(): void {
    this.cargando.set(true);
    this.api.tipos(true).subscribe({ next: r => this.tipos.set(r.items), error: () => this.tipos.set([]) });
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

  // ---------------------------------------------------------------- tipos

  protected crearTipo(): void {
    if (!this.nuevoTipo.trim()) return;
    this.api.crearTipo(this.nuevoTipo.trim()).subscribe({
      next: () => {
        this.nuevoTipo = '';
        this.recargar();
      },
      error: err => this.fallo('No se pudo crear el tipo', err)
    });
  }

  protected renombrarTipo(tipo: TipoProyecto): void {
    void Swal.fire({
      title: 'Renombrar el tipo',
      input: 'text',
      inputValue: tipo.label,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      inputValidator: valor => (valor.trim() ? null : 'El nombre es obligatorio')
    }).then(r => {
      if (!r.isConfirmed) return;
      this.api.renombrarTipo(tipo.id, r.value).subscribe({
        next: () => this.recargar(),
        error: err => this.fallo('No se pudo renombrar', err)
      });
    });
  }

  protected inactivarTipo(tipo: TipoProyecto): void {
    this.confirmarInactivar(`¿Inactivar el tipo «${tipo.label}»?`, () =>
      this.api.inactivarTipo(tipo.id).subscribe({ next: () => this.recargar(), error: err => this.fallo('No se pudo inactivar', err) })
    );
  }

  // ---------------------------------------------------------------- proyectos

  protected elegirLider(persona: PersonaActiva): void {
    this.lider = { documento: persona.documento, nombre: persona.nombre, tieneCorreo: persona.tieneCorreo };
  }

  protected editar(proyecto: Proyecto): void {
    this.editando.set(proyecto);
    this.nombre = proyecto.nombre;
    this.idTipo = proyecto.idTipoProyecto;
    this.lider = proyecto.documentoLider
      ? { documento: proyecto.documentoLider, nombre: proyecto.nombreLider ?? proyecto.documentoLider, tieneCorreo: true }
      : null;
  }

  protected cancelarEdicion(): void {
    this.editando.set(null);
    this.nombre = '';
    this.idTipo = null;
    this.lider = null;
    this.selector()?.limpiar();
  }

  protected guardar(): void {
    if (!this.nombre.trim() || !this.idTipo || !this.lider) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'El nombre, el tipo y el líder responsable son obligatorios.' });
      return;
    }

    const payload = { nombre: this.nombre.trim(), idTipoProyecto: this.idTipo, documentoLider: this.lider.documento };
    const actual = this.editando();
    const peticion = actual ? this.api.actualizar(actual.id, payload) : this.api.crear(payload);
    peticion.subscribe({
      next: () => {
        this.cancelarEdicion();
        this.recargar();
      },
      error: err => this.fallo('No se pudo guardar el proyecto', err)
    });
  }

  protected inactivar(proyecto: Proyecto): void {
    this.confirmarInactivar(
      `¿Inactivar el proyecto «${proyecto.nombre}»? Seguirá asociado a las propuestas que ya lo tienen.`,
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
