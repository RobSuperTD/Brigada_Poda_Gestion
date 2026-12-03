import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Loader estándar de la aplicación. Se usa en todas las operaciones asíncronas
 * (carga de listados, guardado, exportación) y se adapta al tamaño del contenedor
 * donde se instala.
 *
 * Variantes:
 * - `bloque`: ocupa todo el contenedor (carga de página o de una tarjeta).
 * - `tabla`: se pinta sobre el cuerpo de una tabla.
 * - `inline`: se muestra junto a un control (botón, chip).
 * - `boton`: spinner dentro de un botón.
 */
@Component({
  selector: 'app-loader',
  template: `
    @if (variante() === 'boton') {
      <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
    } @else {
      <div class="loader {{ variante() }}" role="status" [attr.aria-busy]="true">
        <span class="loader-spinner" aria-hidden="true"></span>
        @if (texto()) {
          <span class="loader-texto">{{ texto() }}</span>
        }
        <span class="visually-hidden">Cargando</span>
      </div>
    }
  `,
  styleUrl: './loader.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoaderComponent {
  /** Variante del loader. */
  readonly variante = input<'bloque' | 'tabla' | 'inline' | 'boton'>('bloque');

  /** Texto visible bajo el spinner (opcional). */
  readonly texto = input<string>('');
}
