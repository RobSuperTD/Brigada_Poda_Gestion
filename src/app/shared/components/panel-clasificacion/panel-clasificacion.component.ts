import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { CatalogoItem } from '../../../core/models/catalogo.model';
import { ClasificarPropuestaPayload, Propuesta } from '../../../core/models/propuesta.model';
import { CatalogoService } from '../../../core/services/catalogo.service';
import { PropuestaService } from '../../../core/services/propuesta.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';

/**
 * Panel de clasificación del Comité (US-CM-02): proceso, tipo de proceso, camino decidido,
 * criticidad, macroproyecto, proyecto organizacional, grupo de duplicados, responsable y
 * análisis. Cada guardado persiste y genera el evento `clasificacion` en la línea de tiempo.
 */
@Component({
  selector: 'app-panel-clasificacion',
  imports: [FormsModule],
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
  readonly gruposDuplicado = signal<CatalogoItem[]>([]);
  readonly macroproyectos = signal<CatalogoItem[]>([]);
  readonly proyectosOrganizacionales = signal<CatalogoItem[]>([]);

  /** Contador que se incrementa cuando llega un catálogo (dispara la sincronización). */
  private readonly catalogosListos = signal(0);

  readonly formulario = signal<ClasificarPropuestaPayload>({
    procesoId: null,
    caminoDecididoId: null,
    criticidadId: null,
    puntajeCriticidad: null,
    grupoDuplicadoId: null,
    macroproyectoId: null,
    proyectoOrganizacionalId: null,
    responsable: '',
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

    this.catalogoService.listar('grupoduplicado').subscribe(items => {
      this.gruposDuplicado.set(items);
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
  }

  /**
   * Traduce los valores de la propuesta (nombres) a los identificadores de los catálogos.
   * Se reejecuta cuando llegan los catálogos o cambia la propuesta.
   */
  private sincronizarFormulario(): void {
    const propuesta = this.propuesta();
    const categorias = propuesta.categorias ?? [];

    this.formulario.set({
      procesoId: this.procesos().find(item => item.valor === propuesta.proceso)?.id ?? null,
      caminoDecididoId: this.caminosDecididos().find(item => item.valor === propuesta.caminoDecidido)?.id ?? null,
      criticidadId: this.criticidades().find(item => item.valor === propuesta.criticidad)?.id ?? null,
      puntajeCriticidad: propuesta.puntajeCriticidad ?? null,
      grupoDuplicadoId: this.gruposDuplicado().find(item => item.valor === propuesta.grupoDuplicado)?.id ?? null,
      macroproyectoId: this.macroproyectos().find(item => categorias.includes(item.valor))?.id ?? null,
      proyectoOrganizacionalId:
        this.proyectosOrganizacionales().find(item => categorias.includes(item.valor))?.id ?? null,
      responsable: propuesta.responsable ?? '',
      analisisInformacion: propuesta.analisisInformacion ?? ''
    });
  }

  protected actualizar<K extends keyof ClasificarPropuestaPayload>(
    campo: K,
    valor: ClasificarPropuestaPayload[K]
  ): void {
    this.formulario.update(actual => ({ ...actual, [campo]: valor }));
  }

  /** Al elegir una criticidad se limpia el puntaje manual: el backend lo recalcula. */
  protected cambiarCriticidad(valor: number | null): void {
    this.formulario.update(actual => ({
      ...actual,
      criticidadId: valor,
      puntajeCriticidad: null
    }));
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
      puntajeCriticidad: formulario.puntajeCriticidad,
      grupoDuplicadoId: formulario.grupoDuplicadoId,
      macroproyectoId: formulario.macroproyectoId,
      proyectoOrganizacionalId: formulario.proyectoOrganizacionalId,
      responsable: formulario.responsable,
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
    const grupo = this.gruposDuplicado().find(item => item.id === payload.grupoDuplicadoId);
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
      tipoProceso: proceso?.tipo ?? propuesta.tipoProceso,
      caminoDecidido: camino?.valor ?? propuesta.caminoDecidido,
      criticidad: criticidad?.valor ?? propuesta.criticidad,
      grupoDuplicado: grupo?.valor ?? propuesta.grupoDuplicado,
      responsable: payload.responsable ?? propuesta.responsable,
      analisisInformacion: payload.analisisInformacion ?? propuesta.analisisInformacion,
      categorias
    };
  }
}
