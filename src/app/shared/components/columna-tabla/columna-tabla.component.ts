import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  ViewContainerRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PanelFlotanteService } from '../../../core/services/panel-flotante.service';

/** Opción de un filtro de columna. */
export interface OpcionFiltro {
  valor: string | number | boolean | null;
  label: string;
  /** Clase del badge con el que se pinta la opción (p. ej. `estado-nueva`). */
  badge?: string | null;
  /** Título del grupo al que pertenece la opción (se agrupan en el desplegable). */
  grupo?: string | null;
  /**
   * Clave del filtro que activa la opción. Por defecto es el nombre de la columna,
   * pero un mismo desplegable puede agrupar filtros distintos (p. ej. área y subárea).
   */
  clave?: string | null;
}

/** Dirección de orden de una columna. */
export type DireccionOrden = 'asc' | 'desc' | null;

/**
 * Encabezado de columna de una tabla de propuestas.
 *
 * - El icono de ordenamiento va a la **izquierda** del rótulo y solo él dispara el orden
 *   (ascendente → descendente → sin orden).
 * - El icono de filtro va a la **derecha** y abre un desplegable con las opciones del
 *   catálogo. Los filtros de catálogo son múltiples: se pueden elegir varias opciones.
 *
 * El desplegable se monta fuera de la tabla (capa de superposición) para que no lo
 * recorten los contenedores con `overflow: hidden` y para que quede por encima del
 * resto de la tabla. Solo puede haber uno abierto a la vez.
 */
@Component({
  selector: 'th[appColumna]',
  imports: [FormsModule],
  templateUrl: './columna-tabla.component.html',
  styleUrl: './columna-tabla.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.columna-ordenable]': 'columna()',
    '[class.columna-texto-izquierda]': 'alineado() === "izquierda"',
    '[class.columna-texto-centro]': 'alineado() === "centro"',
    '[class.columna-texto-derecha]': 'alineado() === "derecha"'
  }
})
export class ColumnaTablaComponent {
  /** Título de la columna. */
  readonly titulo = input.required<string>();

  /** Clave de ordenamiento de la columna (vacío = no ordenable). */
  readonly columna = input<string | null>(null);

  /** Columna por la que se está ordenando ahora mismo. */
  readonly orden = input<string | null>(null);

  /** Dirección del orden actual. */
  readonly direccion = input<DireccionOrden>(null);

  /** Alineación del contenido de la columna. */
  readonly alineado = input<'izquierda' | 'centro' | 'derecha'>('izquierda');

  /** Opciones del filtro de la columna. */
  readonly opciones = input<OpcionFiltro[]>([]);

  /** Valores filtrados actualmente en la columna (para marcar las opciones activas). */
  readonly valorFiltro = input<string | number | boolean | null>(null);

  /** Valores filtrados actualmente cuando el filtro admite varias opciones. */
  readonly valoresFiltro = input<(string | number)[]>([]);

  /** Indica si el filtro de la columna admite varias opciones a la vez. */
  readonly multiple = input<boolean>(false);

  /** Tipo de rango que incluye el desplegable: horas o fechas. */
  readonly tipoRango = input<'horas' | 'fechas' | null>(null);

  /** Rango de horas seleccionado (minimo y maximo). */
  readonly rangoHoras = input<{ min: number | null; max: number | null }>({ min: null, max: null });

  /** Rango de fechas seleccionado. */
  readonly rangoFechas = input<{ desde: string; hasta: string }>({ desde: '', hasta: '' });

  /** Copia editable del rango de horas (el input es de solo lectura). */
  readonly rangoHorasLocal = signal<{ min: number | null; max: number | null }>({ min: null, max: null });

  /** Copia editable del rango de fechas. */
  readonly rangoFechasLocal = signal<{ desde: string; hasta: string }>({ desde: '', hasta: '' });

  /** Emite el nuevo orden de la columna. */
  readonly ordenar = output<{ columna: string; direccion: DireccionOrden }>();

  /** Emite el valor filtrado (o `null` para quitar el filtro). */
  readonly filtrar = output<{ clave: string; valor: string | number | boolean | null }>();

  /** Emite el rango de horas seleccionado. */
  readonly aplicarRangoHoras = output<{ min: number | null; max: number | null }>();

  /** Emite el rango de fechas seleccionado. */
  readonly aplicarRangoFechas = output<{ desde: string; hasta: string }>();

  private readonly paneles = inject(PanelFlotanteService);
  private readonly vista = inject(ViewContainerRef);

  /** Identificador único de esta columna: permite que solo un filtro esté abierto. */
  private readonly id = this.paneles.nuevoId('columna');

  /** Plantilla con el contenido del desplegable de filtros. */
  readonly plantillaPanel = viewChild.required<TemplateRef<unknown>>('panel');

  /** Botón que abre el desplegable: ancla del panel flotante. */
  readonly botonFiltro = viewChild<ElementRef<HTMLButtonElement>>('botonFiltro');

  /** Estado del desplegable de filtros. */
  readonly panelAbierto = computed(() => this.paneles.estaAbierto(this.id));

  constructor() {
    // El rango se edita en una copia local: al aplicar se devuelve al componente padre.
    effect(() => this.rangoHorasLocal.set(this.rangoHoras()));
    effect(() => this.rangoFechasLocal.set(this.rangoFechas()));
  }

  /** Opciones agrupadas (por el campo `grupo`), en el orden en que llegan. */
  readonly grupos = computed(() => {
    const grupos = new Map<string, OpcionFiltro[]>();

    for (const opcion of this.opciones()) {
      const clave = opcion.grupo ?? '';
      const lista = grupos.get(clave) ?? [];
      lista.push(opcion);
      grupos.set(clave, lista);
    }

    return Array.from(grupos.entries()).map(([titulo, opciones]) => ({ titulo, opciones }));
  });

  /** Indica si hay algún filtro aplicado en la columna. */
  readonly tieneFiltro = computed(() => {
    if (this.multiple()) {
      if (this.valoresFiltro().length > 0) {
        return true;
      }
    } else if (this.valorFiltro() !== null && this.valorFiltro() !== '') {
      return true;
    }

    if (this.tipoRango() === 'horas') {
      const rango = this.rangoHoras();
      return rango.min !== null || rango.max !== null;
    }

    if (this.tipoRango() === 'fechas') {
      const rango = this.rangoFechas();
      return !!rango.desde || !!rango.hasta;
    }

    return false;
  });

  /** Icono del indicador de orden. */
  readonly iconoOrden = computed(() => {
    if (this.orden() !== this.columna()) {
      return 'bi-arrow-down-up';
    }

    return this.direccion() === 'asc' ? 'bi-sort-up' : 'bi-sort-down';
  });

  /** Etiqueta accesible del botón de orden. */
  readonly etiquetaOrden = computed(() => {
    if (this.orden() !== this.columna()) {
      return `Ordenar por ${this.titulo()}`;
    }

    if (this.direccion() === 'asc') {
      return `Ordenado de forma ascendente por ${this.titulo()}. Pulsar para invertir`;
    }

    if (this.direccion() === 'desc') {
      return `Ordenado de forma descendente por ${this.titulo()}. Pulsar para quitar el orden`;
    }

    return `Quitar el orden por ${this.titulo()}`;
  });

  /** Indica si una opción del filtro múltiple está activa. */
  esOpcionActiva(opcion: OpcionFiltro): boolean {
    if (this.multiple()) {
      return this.valoresFiltro().some(valor => String(valor) === String(opcion.valor));
    }

    return opcion.valor === this.valorFiltro();
  }

  /** Alterna el orden de la columna: asc → desc → sin orden. */
  alternarOrden(): void {
    if (!this.columna()) {
      return;
    }

    if (this.orden() !== this.columna()) {
      this.ordenar.emit({ columna: this.columna()!, direccion: 'asc' });
      return;
    }

    if (this.direccion() === 'asc') {
      this.ordenar.emit({ columna: this.columna()!, direccion: 'desc' });
      return;
    }

    this.ordenar.emit({ columna: this.columna()!, direccion: null });
  }

  /** Abre o cierra el desplegable de filtros. */
  alternarPanel(): void {
    if (this.panelAbierto()) {
      this.paneles.cerrar();
      return;
    }

    const boton = this.botonFiltro()?.nativeElement;
    if (!boton) {
      return;
    }

    this.paneles.abrir(
      this.id,
      this.plantillaPanel(),
      {},
      { origen: boton, ancho: 280 },
      this.vista
    );
  }

  /** Selecciona una opción del filtro (o la quita si ya estaba activa). */
  seleccionar(opcion: OpcionFiltro): void {
    const clave = opcion.clave ?? this.columna() ?? '';

    if (this.multiple()) {
      // En los filtros múltiples el panel permanece abierto: se pueden elegir varias opciones.
      this.filtrar.emit({ clave, valor: opcion.valor });
      return;
    }

    const actual = this.valorFiltro();
    this.filtrar.emit({
      clave,
      valor: actual === opcion.valor ? null : opcion.valor
    });

    this.paneles.cerrar();
  }

  /** Quita todos los filtros de la columna. */
  limpiar(): void {
    const clave = this.columna() ?? '';

    if (this.multiple()) {
      // Se quitan todas las opciones: se emite `null` por cada una.
      for (const opcion of this.opciones()) {
        this.filtrar.emit({ clave: opcion.clave ?? clave, valor: null });
      }
    } else {
      this.filtrar.emit({ clave, valor: null });
    }

    if (this.tipoRango() === 'horas') {
      this.aplicarRangoHoras.emit({ min: null, max: null });
    }

    if (this.tipoRango() === 'fechas') {
      this.aplicarRangoFechas.emit({ desde: '', hasta: '' });
    }

    this.paneles.cerrar();
  }

  /** Actualiza un extremo del rango de horas en la copia local. */
  actualizarRangoHoras(extremo: 'min' | 'max', valor: number | null): void {
    this.rangoHorasLocal.update(rango => ({ ...rango, [extremo]: valor }));
  }

  /** Actualiza un extremo del rango de fechas en la copia local. */
  actualizarRangoFechas(extremo: 'desde' | 'hasta', valor: string): void {
    this.rangoFechasLocal.update(rango => ({ ...rango, [extremo]: valor }));
  }

  /** Aplica el rango de horas escrito en el desplegable. */
  aplicarHoras(): void {
    this.aplicarRangoHoras.emit({ ...this.rangoHorasLocal() });
  }

  /** Aplica el rango de fechas escrito en el desplegable. */
  aplicarFechas(): void {
    this.aplicarRangoFechas.emit({ ...this.rangoFechasLocal() });
  }
}
