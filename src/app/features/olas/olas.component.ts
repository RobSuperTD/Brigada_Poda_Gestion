import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';

import { CatalogoItem } from '../../core/models/catalogo.model';
import { CrearOlaPayload, EditarOlaPayload, Ola, PoblacionFoco } from '../../core/models/ola.model';
import { CatalogoService } from '../../core/services/catalogo.service';
import { OlaService } from '../../core/services/ola.service';
import { extraerErrorApi, valorDetalle } from '../../core/utils/error-api.util';
import { BadgeValorComponent } from '../../shared/components/badge-valor/badge-valor.component';
import { EstadoVacioComponent } from '../../shared/components/estado-vacio/estado-vacio.component';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';
import { LoaderComponent } from '../../shared/components/loader/loader.component';

/**
 * Gestión de Olas del Comité (US-OL-01..03): listado, editor con población foco y
 * confirmación de cierre de la ola en curso.
 */
@Component({
  selector: 'app-olas',
  imports: [LoaderComponent, FormsModule, DatePipe, BadgeValorComponent, EstadoVacioComponent, TarjetaEstadisticaComponent],
  templateUrl: './olas.component.html',
  styleUrl: './olas.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OlasComponent implements OnInit {
  private readonly olaService = inject(OlaService);
  private readonly catalogoService = inject(CatalogoService);

  readonly cargando = signal(true);
  readonly olas = signal<Ola[]>([]);
  readonly error = signal<string | null>(null);

  /** Editor: null = creando una ola nueva. */
  readonly editando = signal<Ola | null>(null);
  readonly editorAbierto = signal(false);
  readonly guardando = signal(false);
  readonly errorFormulario = signal<string | null>(null);

  readonly areas = signal<CatalogoItem[]>([]);
  readonly subareas = signal<CatalogoItem[]>([]);
  readonly niveles = signal<CatalogoItem[]>([]);

  readonly formulario = signal<CrearOlaPayload>(this.formularioVacio());
  readonly poblacionFoco = signal<PoblacionFoco[]>([]);

  readonly indicadores = computed(() => {
    const olas = this.olas();

    return [
      { titulo: 'Olas', valor: olas.length, icono: 'bi-layers', variante: 'primary' as const },
      {
        titulo: 'Activas',
        valor: olas.filter(o => o.estado === 'activa').length,
        icono: 'bi-broadcast',
        variante: 'success' as const
      },
      {
        titulo: 'Programadas',
        valor: olas.filter(o => o.estado === 'programada').length,
        icono: 'bi-calendar-event',
        variante: 'info' as const
      },
      {
        titulo: 'Cerradas',
        valor: olas.filter(o => o.estado === 'cerrada').length,
        icono: 'bi-archive',
        variante: 'secondary' as const
      },
      {
        titulo: 'Propuestas',
        valor: olas.reduce((total, ola) => total + ola.cantidadPropuestas, 0),
        icono: 'bi-clipboard-data',
        variante: 'secondary' as const
      }
    ];
  });

  ngOnInit(): void {
    this.cargar();
    this.catalogoService.listar('area').subscribe(items => this.areas.set(items));
    this.catalogoService.listar('nivel').subscribe(items => this.niveles.set(items));
    this.catalogoService.listar('subarea').subscribe(items => this.subareas.set(items));
  }

  protected cargar(): void {
    this.cargando.set(true);

    this.olaService.listar().subscribe({
      next: olas => {
        this.olas.set(olas);
        this.cargando.set(false);
      },
      error: error => {
        this.error.set(extraerErrorApi(error).mensaje);
        this.cargando.set(false);
      }
    });
  }

  // ---------------------------------------------------------------- Editor

  protected abrirEditor(ola: Ola | null): void {
    this.editando.set(ola);
    this.errorFormulario.set(null);

    if (ola) {
      this.formulario.set({
        nombre: ola.nombre,
        descripcion: ola.descripcion ?? '',
        fechaInicio: ola.fechaInicio,
        fechaFin: ola.fechaFin,
        poblacionFoco: [],
        confirmarCierre: false
      });
      this.poblacionFoco.set([...ola.poblacionFoco]);
    } else {
      this.formulario.set(this.formularioVacio());
      this.poblacionFoco.set([]);
    }

    this.editorAbierto.set(true);
  }

  protected cerrarEditor(): void {
    this.editorAbierto.set(false);
    this.editando.set(null);
  }

  protected actualizar<K extends keyof CrearOlaPayload>(
    campo: K,
    valor: CrearOlaPayload[K]
  ): void {
    this.formulario.update(actual => ({ ...actual, [campo]: valor }));
  }

  // ---------------------------------------------------------------- Población foco

  protected agregarFiltro(): void {
    this.poblacionFoco.update(actual => [...actual, { tipo: 'area', valor: '' }]);
  }

  protected quitarFiltro(indice: number): void {
    this.poblacionFoco.update(actual => actual.filter((_, i) => i !== indice));
  }

  protected actualizarFiltro(indice: number, campo: keyof PoblacionFoco, valor: string): void {
    this.poblacionFoco.update(actual =>
      actual.map((filtro, i) => (i === indice ? { ...filtro, [campo]: valor } : filtro))
    );
  }

  /** Valores posibles según el tipo de filtro elegido (áreas, subáreas o niveles). */
  protected valoresFiltro(tipo: PoblacionFoco['tipo']): CatalogoItem[] {
    switch (tipo) {
      case 'area':
        return this.areas();
      case 'subarea':
        return this.subareas();
      case 'nivel':
        return this.niveles();
      default:
        return [];
    }
  }

  protected requiereValor(tipo: PoblacionFoco['tipo']): boolean {
    return tipo !== 'miembro_comite';
  }

  // ---------------------------------------------------------------- Guardado

  protected guardar(): void {
    const formulario = this.formulario();
    const editando = this.editando();

    if (!formulario.nombre.trim()) {
      this.errorFormulario.set('El nombre de la ola es obligatorio.');
      return;
    }

    if (!formulario.fechaInicio || !formulario.fechaFin) {
      this.errorFormulario.set('Indique la fecha de inicio y la fecha de fin.');
      return;
    }

    if (formulario.fechaFin < formulario.fechaInicio) {
      this.errorFormulario.set('La fecha de fin no puede ser anterior a la fecha de inicio.');
      return;
    }

    const poblacion = this.poblacionFoco().filter(filtro => !this.requiereValor(filtro.tipo) || filtro.valor.trim());
    this.guardando.set(true);
    this.errorFormulario.set(null);

    if (editando) {
      const payload: EditarOlaPayload = {
        nombre: formulario.nombre.trim(),
        descripcion: formulario.descripcion ?? null,
        fechaInicio: formulario.fechaInicio,
        fechaFin: formulario.fechaFin,
        poblacionFoco: poblacion
      };

      this.olaService.editar(editando.idOla, payload).subscribe({
        next: () => {
          this.guardando.set(false);
          this.cerrarEditor();
          this.cargar();
          this.notificar('exito', 'Ola actualizada');
        },
        error: error => {
          this.guardando.set(false);
          this.errorFormulario.set(extraerErrorApi(error).mensaje);
        }
      });

      return;
    }

    const payload: CrearOlaPayload = { ...formulario, poblacionFoco: poblacion };

    this.olaService.crear(payload).subscribe({
      next: () => {
        this.guardando.set(false);
        this.cerrarEditor();
        this.cargar();
        this.notificar('exito', 'Ola creada');
      },
      error: error => this.manejarErrorCreacion(error)
    });
  }

  /**
   * Ante un 409 OLA_EN_CURSO se informa qué ola se cerraría y se pide confirmación;
   * con la confirmación se reintenta la creación (US-OL-01).
   */
  private manejarErrorCreacion(error: unknown): void {
    this.guardando.set(false);

    const errorApi = extraerErrorApi(error);

    if (errorApi.codigo !== 'OLA_EN_CURSO') {
      this.errorFormulario.set(errorApi.mensaje);
      return;
    }

    const nombreOla = valorDetalle(errorApi, 'olaNombre');

    Swal.fire({
      title: 'Ya existe una ola en curso',
      text: nombreOla
        ? `Al crear la nueva ola se cerrará «${nombreOla}». ¿Desea continuar?`
        : errorApi.mensaje,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Cerrar y crear',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    }).then(result => {
      if (!result.isConfirmed) {
        this.cerrarEditor();
        return;
      }

      this.guardando.set(true);
      this.formulario.update(actual => ({ ...actual, confirmarCierre: true }));

      this.olaService.crear({ ...this.formulario(), poblacionFoco: this.poblacionFoco() }).subscribe({
        next: () => {
          this.guardando.set(false);
          this.cerrarEditor();
          this.cargar();
          this.notificar('exito', 'Ola creada');
        },
        error: reintento => {
          this.guardando.set(false);
          this.errorFormulario.set(extraerErrorApi(reintento).mensaje);
        }
      });
    });
  }

  // ---------------------------------------------------------------- Cierre

  protected async cerrar(ola: Ola): Promise<void> {
    const confirmacion = await Swal.fire({
      title: `¿Cerrar la ola «${ola.nombre}»?`,
      text: 'Las propuestas ya creadas conservan su asociación a la ola.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Cerrar ola',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.olaService.cerrar(ola.idOla).subscribe({
      next: () => {
        this.cargar();
        this.notificar('exito', 'Ola cerrada');
      },
      error: error => this.notificar('error', extraerErrorApi(error).mensaje)
    });
  }

  // ---------------------------------------------------------------- Utilidades

  protected resumenPoblacion(ola: Ola): string {
    if (ola.poblacionFoco.length === 0) {
      return 'Población general';
    }

    return ola.poblacionFoco
      .map(filtro => `${this.etiquetaTipo(filtro.tipo)}: ${filtro.valor || '—'}`)
      .join(' · ');
  }

  protected etiquetaTipo(tipo: PoblacionFoco['tipo']): string {
    switch (tipo) {
      case 'area':
        return 'Área';
      case 'subarea':
        return 'Subárea';
      case 'nivel':
        return 'Nivel';
      default:
        return 'Comité';
    }
  }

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

  private formularioVacio(): CrearOlaPayload {
    const hoy = new Date().toISOString().slice(0, 10);

    return {
      nombre: '',
      descripcion: '',
      fechaInicio: hoy,
      fechaFin: hoy,
      poblacionFoco: [],
      confirmarCierre: false
    };
  }
}
