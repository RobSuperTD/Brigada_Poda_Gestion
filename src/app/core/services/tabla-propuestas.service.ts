import { computed, inject, Injectable, signal, WritableSignal } from '@angular/core';

import { AreaOrganizacion, CatalogoItem } from '../models/catalogo.model';
import { FiltroPropuestas } from '../models/propuesta.model';
import { Ola } from '../models/ola.model';
import { CampoAgrupacion } from '../utils/agrupacion-tabla.util';
import { CatalogoService } from './catalogo.service';
import { OlaService } from './ola.service';

/**
 * Estado de las tablas de propuestas (backlog global, mis propuestas y aprobaciones).
 *
 * Concentra los filtros por columna (los de catálogo aceptan varias opciones a la vez),
 * el orden, la búsqueda, la agrupación y la paginación para que las tres pantallas
 * se comporten igual.
 */
@Injectable({ providedIn: 'root' })
export class TablaPropuestasService {
  private readonly catalogoService = inject(CatalogoService);
  private readonly olaService = inject(OlaService);

  // ---------------------------------------------------------------- Filtros

  /** Estados seleccionados (filtro de catálogo múltiple). */
  readonly estadosSel = signal<string[]>([]);
  /** Caminos sugeridos seleccionados (filtro de catálogo múltiple). */
  readonly caminosSugeridosSel = signal<string[]>([]);
  /** Caminos decididos seleccionados (filtro de catálogo múltiple). */
  readonly caminosDecididosSel = signal<string[]>([]);
  /** Procesos seleccionados (filtro de catálogo múltiple). */
  readonly procesosSel = signal<string[]>([]);
  /** Olas seleccionadas (filtro de catálogo múltiple). */
  readonly olasSel = signal<number[]>([]);
  /** Responsables de Comité seleccionados (filtro de catálogo múltiple). */
  readonly responsablesSel = signal<number[]>([]);
  /** Grupos de duplicados seleccionados (filtro de catálogo múltiple). */
  readonly gruposDuplicadoSel = signal<number[]>([]);

  readonly criticidad = signal('');
  readonly proceso = signal('');
  readonly area = signal('');
  readonly subarea = signal('');
  readonly requiereAprobacion = signal<'' | 'true' | 'false'>('');
  readonly horasMesMin = signal<number | null>(null);
  readonly horasMesMax = signal<number | null>(null);
  readonly desde = signal('');
  readonly hasta = signal('');

  /** Deja solo las propuestas cuyo responsable es el usuario en sesión. */
  readonly soloMiResponsable = signal(false);

  // ---------------------------------------------------------------- Orden, búsqueda y agrupación

  readonly orden = signal<string>('fecha');
  readonly direccion = signal<'asc' | 'desc' | null>(null);
  readonly busqueda = signal('');
  /** Campo por el que se agrupan las filas (vacío = sin agrupar). */
  readonly agruparPor = signal<CampoAgrupacion | ''>('');

  // ---------------------------------------------------------------- Catálogos

  readonly procesos = signal<CatalogoItem[]>([]);
  readonly caminos = signal<CatalogoItem[]>([]);
  readonly criticidades = signal<CatalogoItem[]>([]);
  readonly estados = signal<CatalogoItem[]>([]);
  readonly areas = signal<AreaOrganizacion[]>([]);
  readonly olas = signal<Ola[]>([]);
  /** Miembros del Comité de Poda (catálogo de responsables). */
  readonly miembrosComite = signal<CatalogoItem[]>([]);

  /** Catálogos cargados: solo se piden una vez. */
  private cargados = false;

  /** Subáreas de la fuente organizacional externa, filtradas por el área seleccionada. */
  readonly subareasVisibles = computed(() => {
    const area = this.area();

    if (!area) {
      return this.areas().flatMap(item => item.subareas);
    }

    return this.areas().find(item => item.area === area)?.subareas ?? [];
  });

  /** Carga los catálogos que alimentan los filtros de columna. */
  cargarCatalogos(): void {
    if (this.cargados) {
      return;
    }

    this.cargados = true;

    this.catalogoService.listar('proceso').subscribe(items => this.procesos.set(items));
    this.catalogoService.listar('camino').subscribe(items =>
      this.caminos.set(items.filter(item => item.tipo === 'decidido'))
    );
    this.catalogoService.listar('criticidad').subscribe(items => this.criticidades.set(items));
    this.catalogoService.listar('estadopropuesta').subscribe(items => this.estados.set(items));
    this.catalogoService.listar('miembrocomite').subscribe(items => this.miembrosComite.set(items));
    this.catalogoService.areas().subscribe(items => this.areas.set(items));
    this.olaService.listar().subscribe(items => this.olas.set(items));
  }

  // ---------------------------------------------------------------- Acciones

  /** Aplica el orden elegido en el encabezado de una columna. */
  aplicarOrden(columna: string, direccion: 'asc' | 'desc' | null): void {
    if (direccion === null) {
      this.orden.set('fecha');
      this.direccion.set(null);
      return;
    }

    this.orden.set(columna);
    this.direccion.set(direccion);
  }

  /**
   * Aplica (o quita) el filtro de una columna. Los filtros de catálogo son múltiples:
   * se accumulates la opción escolhida y se quita si ya estaba activa.
   */
  aplicarFiltro(clave: string, valor: string | number | boolean | null): void {
    switch (clave) {
      case 'estado':
        this.alternar(this.estadosSel, valor === null ? null : String(valor));
        break;
      case 'caminoSugerido':
        this.alternar(this.caminosSugeridosSel, valor === null ? null : String(valor));
        break;
      case 'caminoDecidido':
        this.alternar(this.caminosDecididosSel, valor === null ? null : String(valor));
        break;
      case 'proceso':
        this.alternar(this.procesosSel, valor === null ? null : String(valor));
        break;
      case 'olaId':
        this.alternar(this.olasSel, valor === null ? null : Number(valor));
        break;
      case 'criticidad':
        this.criticidad.set(valor === null ? '' : String(valor));
        break;
      case 'area':
        this.area.set(valor === null ? '' : String(valor));
        this.subarea.set('');
        this.requiereAprobacion.set('');
        break;
      case 'subarea':
        this.subarea.set(valor === null ? '' : String(valor));
        this.area.set('');
        this.requiereAprobacion.set('');
        break;
      case 'requiereAprobacion':
        this.requiereAprobacion.set(valor === null ? '' : String(valor) === 'true' ? 'true' : 'false');
        this.area.set('');
        this.subarea.set('');
        break;
      case 'responsableId':
        this.alternar(this.responsablesSel, valor === null ? null : Number(valor));
        break;
      case 'grupoDuplicadoId':
        this.alternar(this.gruposDuplicadoSel, valor === null ? null : Number(valor));
        break;
      default:
        break;
    }
  }

  /** Agrega o quita un valor de una lista de selección múltiple. */
  private alternar<T>(lista: WritableSignal<T[]>, valor: T | null): void {
    if (valor === null) {
      lista.set([]);
      return;
    }

    const actual = lista();
    lista.set(actual.includes(valor) ? actual.filter(item => item !== valor) : [...actual, valor]);
  }

  /** Aplica el rango de horas al mes. */
  aplicarRangoHoras(rango: { min: number | null; max: number | null }): void {
    this.horasMesMin.set(rango.min);
    this.horasMesMax.set(rango.max);
  }

  /** Aplica el rango de fechas. */
  aplicarRangoFechas(rango: { desde: string; hasta: string }): void {
    this.desde.set(rango.desde);
    this.hasta.set(rango.hasta);
  }

  /** Limpia todos los filtros, el orden, la agrupación y la búsqueda. */
  limpiarTodo(): void {
    this.estadosSel.set([]);
    this.caminosSugeridosSel.set([]);
    this.caminosDecididosSel.set([]);
    this.procesosSel.set([]);
    this.olasSel.set([]);
    this.criticidad.set('');
    this.proceso.set('');
    this.area.set('');
    this.subarea.set('');
    this.requiereAprobacion.set('');
    this.horasMesMin.set(null);
    this.horasMesMax.set(null);
    this.desde.set('');
    this.hasta.set('');
    this.responsablesSel.set([]);
    this.gruposDuplicadoSel.set([]);
    this.soloMiResponsable.set(false);
    this.orden.set('fecha');
    this.direccion.set(null);
    this.agruparPor.set('');
    this.busqueda.set('');
  }

  /** Construye el filtro que viaja al backend. */
  construirFiltro(
    alcance: 'mio' | 'equipo' | 'backlog',
    page: number,
    pageSize: number
  ): FiltroPropuestas {
    return {
      alcance,
      estado: this.estadosSel().length ? this.estadosSel() : null,
      busqueda: this.busqueda() || null,
      caminoSugerido: this.caminosSugeridosSel().length ? this.caminosSugeridosSel() : null,
      caminoDecidido: this.caminosDecididosSel().length ? this.caminosDecididosSel() : null,
      criticidad: this.criticidad() || null,
      proceso: this.procesosSel().length ? this.procesosSel() : null,
      area: this.area() || null,
      subarea: this.subarea() || null,
      requiereAprobacion:
        this.requiereAprobacion() === '' ? null : this.requiereAprobacion() === 'true',
      horasMesMin: this.horasMesMin(),
      horasMesMax: this.horasMesMax(),
      desde: this.desde() || null,
      hasta: this.hasta() || null,
      olaIds: this.olasSel().length ? this.olasSel() : null,
      grupoDuplicadoIds: this.gruposDuplicadoSel().length ? this.gruposDuplicadoSel() : null,
      responsableIds: this.responsablesSel().length ? this.responsablesSel() : null,
      soloMiResponsable: this.soloMiResponsable() ? true : null,
      orden: this.orden() as FiltroPropuestas['orden'],
      direccion: this.direccion(),
      page,
      pageSize
    };
  }
}
