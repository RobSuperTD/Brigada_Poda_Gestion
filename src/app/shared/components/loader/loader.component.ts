import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Tamaños del loader: es lo único que cambia entre un uso y otro. */
export type TamanoLoader = 'xs' | 'sm' | 'md' | 'lg';

/**
 * Loader único de la aplicación: un aro que gira. Se usa en **toda** operación asíncrona (cargar una lista o una
 * tarjeta, guardar, enviar, validar) y solo varía el tamaño:
 *
 * - `xs`: dentro de un botón o junto a un texto.
 * - `sm`: junto a un control o en un encabezado.
 * - `md`: en una tarjeta o un bloque pequeño (por defecto).
 * - `lg`: carga de una página o de una tabla.
 *
 * El texto es opcional. Para ubicarlo: `centrado` lo centra en su bloque con aire alrededor y `superpuesto` lo pone sobre un contenedor
 * con `position: relative`, atenuando lo que haya debajo; `pantalla` cubre toda la ventana (guardados que bloquean la página). En un botón hereda el color del texto del botón.
 */
@Component({
  selector: 'app-loader',
  template: `
    <span class="loader-aro" aria-hidden="true"></span>
    @if (texto()) {
      <span class="loader-texto">{{ texto() }}</span>
    } @else {
      <span class="visually-hidden">Cargando</span>
    }
  `,
  styleUrl: './loader.component.scss',
  host: {
    role: 'status',
    'aria-live': 'polite',
    '[class]': '"loader-" + tamano()',
    '[class.loader-centrado]': 'centrado()',
    '[class.loader-superpuesto]': 'superpuesto()',
    '[class.loader-pantalla]': 'pantalla()'
  },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoaderComponent {
  readonly tamano = input<TamanoLoader>('md');

  /** Texto visible junto al aro (opcional). */
  readonly texto = input<string>('');

  /** Lo centra en su bloque, con aire alrededor. */
  readonly centrado = input<boolean>(false);

  /** Lo superpone al contenedor (que debe tener `position: relative`), atenuando el contenido. */
  readonly superpuesto = input<boolean>(false);

  /** Cubre toda la ventana y bloquea la interacción mientras dura (guardar o actualizar datos de la página). */
  readonly pantalla = input<boolean>(false);
}
