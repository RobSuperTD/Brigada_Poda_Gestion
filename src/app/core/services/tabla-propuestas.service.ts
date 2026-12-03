import { inject, Injectable, computed, signal } from '@angular/core';

import { AreaOrganizacion, CatalogoItem } from '../models/catalogo.model';
import { FiltroPropuestas } from '../models/propuesta.model';
import { Ola } from '../models/ola.model';
import { CatalogoService } from './catalogo.service';
import { OlaService } from './ola.service';

/**
 * Estado de las tablas de propuestas (backlog global, mis propuestas y aprobaciones).
 *
 * Concentra los filtros por columna, el orden y la búsqueda para que las tres pantallas
 * se comporten igual: el filtro se aplica sobre la tabla (icono junto al nombre de la
 * columna), el orden es del servidor y la búsqueda es libre sobre varios campos.
 */
@Injectable({ providedIn: 'root' })
export class TablaPropuestasService {
  private readonly catalogoService = inject(CatalogoService);
  private readonly olaService = inject(OlaService);

  // ---------------------------------------------------------------- Filtros

  readonly estado = signal('');
  readonly caminoDecidido = signal('');
  readonly criticidad = signal('');
  readonly proceso = signal('');
  readonly area = signal('');
  readonly subarea = signal('');
  readonly requiereAprobacion = signal<'' | 'true' | 'false'>('');
  readonly horasMesMin = signal<number | null>(null);
  readonly horasMesMax = signal<number | null>(null);
  readonly desde = signal('');
  readonly hasta = signal('');
  readonly olaId = signal<number | null>(null);
  readonly grupoDuplicadoId = signal<number | null>(null);

  // ---------------------------------------------------------------- Orden y búsqueda

  readonly orden = signal<string>('fecha');
  readonly direccion = signal<'asc' | 'desc' | null>(null);
  readonly busqueda = signal('');

  // ---------------------------------------------------------------- Catálogos

  readonly procesos = signal<CatalogoItem[]>([]);
  readonly caminos = signal<CatalogoItem[]>([]);
  readonly criticidades = signal<CatalogoItem[]>([]);
  readonly estados = signal<CatalogoItem[]>([]);
  readonly areas = signal<AreaOrganizacion[]>([]);
  readonly olas = signal<Ola[]>([]);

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

  /** Aplica (o quita) el filtro de una columna. */
  aplicarFiltro(clave: string, valor: string | number | boolean | null): void {
    switch (clave) {
      case 'estado':
        this.estado.set(valor === null ? '' : String(valor));
        break;
      case 'caminoDecidido':
        this.caminoDecidido.set(valor === null ? '' : String(valor));
        break;
      case 'criticidad':
        this.criticidad.set(valor === null ? '' : String(valor));
        break;
      case 'proceso':
        this.proceso.set(valor === null ? '' : String(valor));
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
      case 'olaId':
        this.olaId.set(valor === null ? null : Number(valor));
        break;
      case 'grupoDuplicadoId':
        this.grupoDuplicadoId.set(valor === null ? null : Number(valor));
        break;
      default:
        break;
    }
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

  /** Limpia todos los filtros, el orden y la búsqueda. */
  limpiarTodo(): void {
    this.estado.set('');
    this.caminoDecidido.set('');
    this.criticidad.set('');
    this.proceso.set('');
    this.area.set('');
    this.subarea.set('');
    this.requiereAprobacion.set('');
    this.horasMesMin.set(null);
    this.horasMesMax.set(null);
    this.desde.set('');
    this.hasta.set('');
    this.olaId.set(null);
    this.grupoDuplicadoId.set(null);
    this.orden.set('fecha');
    this.direccion.set(null);
    this.busqueda.set('');
  }

  /** Construye el filtro que viaja al backend. */
  construirFiltro(alcance: 'mio' | 'equipo' | 'backlog', page: number, pageSize: number): FiltroPropuestas {
    return {
      alcance,
      estado: this.estado() || null,
      busqueda: this.busqueda() || null,
      caminoDecidido: this.caminoDecidido() || null,
      criticidad: this.criticidad() || null,
      proceso: this.proceso() || null,
      area: this.area() || null,
      subarea: this.subarea() || null,
      requiereAprobacion: this.requiereAprobacion() === '' ? null : this.requiereAprobacion() === 'true',
      horasMesMin: this.horasMesMin(),
      horasMesMax: this.horasMesMax(),
      desde: this.desde() || null,
      hasta: this.hasta() || null,
      olaId: this.olaId(),
      grupoDuplicadoId: this.grupoDuplicadoId(),
      orden: this.orden() as FiltroPropuestas['orden'],
      direccion: this.direccion(),
      page,
      pageSize
    };
  }
}
