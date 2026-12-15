import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';

import Swal from 'sweetalert2';

import { CatalogoItem } from '../../../core/models/catalogo.model';
import { ClasificarPropuestaPayload, GrupoDuplicado, Propuesta } from '../../../core/models/propuesta.model';
import { CatalogoService } from '../../../core/services/catalogo.service';
import { PropuestaService } from '../../../core/services/propuesta.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { LoaderComponent } from '../loader/loader.component';

/**
 * Panel de clasificación del Comité (US-CM-02): proceso, tipo de proceso, camino decidido,
 * criticidad, macroproyecto, proyecto organizacional, grupo de duplicados, responsable y
 * análisis. Cada guardado persiste y genera el evento `clasificacion` en la línea de tiempo.
 */
@Component({
  selector: 'app-panel-clasificacion',
  imports: [LoaderComponent, FormsModule],
  templateUrl: './panel-clasificacion.component.html',
  styleUrl: './panel-clasificacion.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PanelClasificacionComponent {
  private readonly catalogoService = inject(CatalogoService);
  private readonly propuestaService = inject(PropuestaService);

  /** Propuesta a clasificar (entrada). */
  readonly propuesta = input.required<Propuesta>();

  /** Emite la propuesta ya clasificada para que la tabla se refresque. */
  readonly clasificada = output<Propuesta>();

  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);

  readonly procesos = signal<CatalogoItem[]>([]);
  readonly caminosDecididos = signal<CatalogoItem[]>([]);
  readonly criticidades = signal<CatalogoItem[]>([]);
  readonly gruposDuplicado = signal<GrupoDuplicado[]>([]);
  /** Miembros del Comité de Poda (catalogo de responsables). */
  readonly miembrosComite = signal<CatalogoItem[]>([]);
  /** Datos del grupo de duplicados que se está creando. */
  readonly nuevoGrupoNombre = signal('');
  readonly nuevoGrupoDescripcion = signal('');
  readonly creandoGrupo = signal(false);
  readonly macroproyectos = signal<CatalogoItem[]>([]);
  readonly proyectosOrganizacionales = signal<CatalogoItem[]>([]);

  /** Contador que se incrementa cuando llega un catálogo (dispara la sincronización). */
  private readonly catalogosListos = signal(0);

  readonly formulario = signal<ClasificarPropuestaPayload>({
    procesoId: null,
    caminoDecididoId: null,
    criticidadId: null,
    grupoDuplicadoId: null,
    macroproyectoId: null,
    proyectoOrganizacionalId: null,
    responsableDocumento: null,
    analisisInformacion: ''
  });

  /** Categorías que ya tiene la propuesta (para marcar la opción actual). */
  readonly categoriasActuales = computed(() => this.propuesta().categorias ?? []);

  /** Criticidad vigente de la propuesta, para mostrar el puntaje mínimo. */
  readonly criticidadActual = computed(() => {
    const id = this.formulario().criticidadId;
    return this.criticidades().find(c => c.id === id) ?? null;
  });

  constructor() {
    this.cargarCatalogos();

    // El formulario se sincroniza cuando cambia la propuesta o cuando llegan los catálogos:
    // el effect solo corre con el input ya disponible (evita NG0950).
    effect(() => {
      this.propuesta();
      this.catalogosListos();
      this.sincronizarFormulario();
    });
  }

  protected cargarCatalogos(): void {
    this.catalogoService.listar('proceso').subscribe(items => {
      this.procesos.set(items);
      this.catalogosListos.update(valor => valor + 1);
    });

    this.catalogoService.listar('criticidad').subscribe(items => {
      this.criticidades.set(items);
      this.catalogosListos.update(valor => valor + 1);
    });

    this.catalogoService.listar('categoria').subscribe(items => {
      this.macroproyectos.set(items.filter(item => item.tipo === 'macroproyecto'));
      this.proyectosOrganizacionales.set(items.filter(item => item.tipo === 'proyecto_organizacional'));
      this.catalogosListos.update(valor => valor + 1);
    });

    this.catalogoService.listar('camino').subscribe(items => {
      this.caminosDecididos.set(items.filter(item => item.tipo === 'decidido'));
      this.catalogosListos.update(valor => valor + 1);
    });

    this.catalogoService.listar('miembrocomite').subscribe(items => {
      this.miembrosComite.set(items);
      this.catalogosListos.update(valor => valor + 1);
    });

    this.cargarGruposDuplicados();
  }

  /** Los grupos de duplicados se administran con CRUD: no hay siembra previa. */
  private cargarGruposDuplicados(): void {
    this.propuestaService.gruposDuplicados().subscribe(items => {
      this.gruposDuplicado.set(items);
      this.catalogosListos.update(valor => valor + 1);
    });
  }

  /** Crea un grupo de duplicados y lo deja seleccionado. */
  protected crearGrupo(): void {
    const nombre = this.nuevoGrupoNombre().trim();

    if (nombre.length < 3) {
      this.error.set('El nombre del grupo debe tener al menos 3 caracteres.');
      return;
    }

    this.creandoGrupo.set(true);
    this.error.set(null);

    this.propuestaService.crearGrupoDuplicado({
      nombre,
      descripcion: this.nuevoGrupoDescripcion().trim() || null
    }).subscribe({
      next: grupo => {
        this.creandoGrupo.set(false);
        this.nuevoGrupoNombre.set('');
        this.nuevoGrupoDescripcion.set('');
        this.gruposDuplicado.update(items => [...items, grupo]);
        this.actualizar('grupoDuplicadoId', grupo.idGrupoDuplicado);
      },
      error: error => {
        this.creandoGrupo.set(false);
        this.error.set(extraerErrorApi(error).mensaje);
      }
    });
  }

  /** Renombra un grupo de duplicados. */
  protected async renombrarGrupo(grupo: GrupoDuplicado): Promise<void> {
    const { value: nombre } = await Swal.fire({
      title: 'Renombrar grupo de duplicados',
      input: 'text',
      inputValue: grupo.nombre,
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      inputValidator: valor => (!valor || valor.trim().length < 3) ? 'Escribe un nombre de al menos 3 caracteres.' : undefined
    });

    if (!nombre || !nombre.trim()) {
      return;
    }

    this.propuestaService.editarGrupoDuplicado(grupo.idGrupoDuplicado, {
      codigo: grupo.codigo,
      nombre: nombre.trim(),
      descripcion: grupo.descripcion ?? null
    }).subscribe({
      next: actualizado => {
        this.gruposDuplicado.update(items =>
          items.map(item => item.idGrupoDuplicado === actualizado.idGrupoDuplicado ? actualizado : item));
      },
      error: error => this.error.set(extraerErrorApi(error).mensaje)
    });
  }

  /** Da de baja un grupo de duplicados (borrado lógico). */
  protected async eliminarGrupo(grupo: GrupoDuplicado): Promise<void> {
    const confirmacion = await Swal.fire({
      title: `¿Eliminar el grupo «${grupo.nombre}»?`,
      text: 'Las propuestas agrupadas quedarán sin grupo. La acción no se puede deshacer.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.propuestaService.eliminarGrupoDuplicado(grupo.idGrupoDuplicado).subscribe({
      next: () => {
        this.gruposDuplicado.update(items => items.filter(item => item.idGrupoDuplicado !== grupo.idGrupoDuplicado));

        if (this.formulario().grupoDuplicadoId === grupo.idGrupoDuplicado) {
          this.actualizar('grupoDuplicadoId', null);
        }
      },
      error: error => this.error.set(extraerErrorApi(error).mensaje)
    });
  }

  /**
   * Traduce los valores de la propuesta (nombres) a los identificadores de los catálogos.
   * Se reejecuta cuando llegan los catálogos o cambia la propuesta.
   */
  private sincronizarFormulario(): void {
    // Las lecturas de los catalogos no se rastrean (untracked): si se rastrearan, cada vez
    // que se crea o renombra un grupo de duplicados se perderia lo que el usuario eligio.
    untracked(() => {
      const propuesta = this.propuesta();
      const categorias = propuesta.categorias ?? [];

      this.formulario.set({
        procesoId: this.procesos().find(item => item.valor === propuesta.proceso)?.id ?? null,
        caminoDecididoId: this.caminosDecididos().find(item => item.valor === propuesta.caminoDecidido)?.id ?? null,
        criticidadId: this.criticidades().find(item => item.valor === propuesta.criticidad)?.id ?? null,
        grupoDuplicadoId:
          this.gruposDuplicado().find(item => item.codigo === propuesta.grupoDuplicado)?.idGrupoDuplicado ?? null,
        macroproyectoId: this.macroproyectos().find(item => categorias.includes(item.valor))?.id ?? null,
        proyectoOrganizacionalId:
          this.proyectosOrganizacionales().find(item => categorias.includes(item.valor))?.id ?? null,
        responsableDocumento: propuesta.responsableDocumento ?? null,
        analisisInformacion: propuesta.analisisInformacion ?? ''
      });
    });
  }

  protected actualizar<K extends keyof ClasificarPropuestaPayload>(
    campo: K,
    valor: ClasificarPropuestaPayload[K]
  ): void {
    this.formulario.update(actual => ({ ...actual, [campo]: valor }));
  }

  protected guardar(): void {
    const propuesta = this.propuesta();
    const formulario = this.formulario();

    this.guardando.set(true);
    this.error.set(null);

    const payload: ClasificarPropuestaPayload = {
      procesoId: formulario.procesoId,
      caminoDecididoId: formulario.caminoDecididoId,
      criticidadId: formulario.criticidadId,
      grupoDuplicadoId: formulario.grupoDuplicadoId,
      macroproyectoId: formulario.macroproyectoId,
      proyectoOrganizacionalId: formulario.proyectoOrganizacionalId,
      responsableDocumento: formulario.responsableDocumento,
      analisisInformacion: formulario.analisisInformacion
    };

    this.propuestaService.clasificar(propuesta.idPropuesta, payload).subscribe({
      next: () => {
        this.guardando.set(false);
        this.clasificada.emit({ ...propuesta, ...this.reflejarCambios(propuesta, payload) });
      },
      error: error => {
        this.guardando.set(false);
        this.error.set(extraerErrorApi(error).mensaje);
      }
    });
  }

  /** Refleja en el modelo local lo que el backend acaba de persistir. */
  private reflejarCambios(propuesta: Propuesta, payload: ClasificarPropuestaPayload): Propuesta {
    const proceso = this.procesos().find(item => item.id === payload.procesoId);
    const camino = this.caminosDecididos().find(item => item.id === payload.caminoDecididoId);
    const criticidad = this.criticidades().find(item => item.id === payload.criticidadId);
    const grupo = this.gruposDuplicado().find(item => item.idGrupoDuplicado === payload.grupoDuplicadoId);
    const responsable = this.miembrosComite().find(item => item.valor === payload.responsableDocumento);
    const macro = this.macroproyectos().find(item => item.id === payload.macroproyectoId);
    const proyecto = this.proyectosOrganizacionales().find(item => item.id === payload.proyectoOrganizacionalId);

    const categorias = [...(propuesta.categorias ?? [])];
    const quitar = (valor?: string) => {
      const indice = categorias.indexOf(valor ?? '');
      if (indice >= 0) categorias.splice(indice, 1);
    };

    quitar(macro?.valor);
    quitar(proyecto?.valor);
    if (macro?.valor) categorias.push(macro.valor);
    if (proyecto?.valor) categorias.push(proyecto.valor);

    return {
      ...propuesta,
      proceso: proceso?.valor ?? propuesta.proceso,
      procesoLabel: proceso?.label ?? propuesta.procesoLabel,
      tipoProceso: proceso?.tipo ?? propuesta.tipoProceso,
      caminoDecidido: camino?.valor ?? propuesta.caminoDecidido,
      caminoDecididoLabel: camino?.label ?? propuesta.caminoDecididoLabel,
      criticidad: criticidad?.valor ?? propuesta.criticidad,
      criticidadLabel: criticidad?.label ?? propuesta.criticidadLabel,
      grupoDuplicado: grupo?.codigo ?? propuesta.grupoDuplicado,
      grupoDuplicadoLabel: grupo?.nombre ?? propuesta.grupoDuplicadoLabel,
      responsableDocumento: payload.responsableDocumento ?? propuesta.responsableDocumento,
      responsable: responsable?.label ?? propuesta.responsable,
      analisisInformacion: payload.analisisInformacion ?? propuesta.analisisInformacion,
      categorias
    };
  }
}
