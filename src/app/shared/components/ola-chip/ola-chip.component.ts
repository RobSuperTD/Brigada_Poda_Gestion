import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Etiqueta de la ola a la que pertenece una propuesta. Cuando la propuesta no tiene ola,
 * muestra un texto discreto para que la columna nunca quede vacía.
 */
@Component({
  selector: 'app-ola-chip',
  template: `
    @if (olaNombre()) {
      <span class="ola-chip" [title]="olaNombre()">
        <i class="bi bi-layers" aria-hidden="true"></i>{{ olaNombre() }}
      </span>
    } @else {
      <span class="text-muted small">Sin ola</span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OlaChipComponent {
  readonly olaId = input<number | null | undefined>(null);
  readonly olaNombre = input<string | null | undefined>(null);
  readonly olaEstadoLabel = input<string | null | undefined>(null);
}
