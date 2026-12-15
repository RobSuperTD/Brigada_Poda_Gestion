import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-badge-estado',
  template: `<span class="badge rounded-pill estado-badge" [class]="clase()">{{ texto() }}</span>`,
  styles: [
    `
      .estado-badge {
        font-weight: 600;
        font-size: 0.72rem;
        padding: 0.35em 0.65em;
        letter-spacing: 0.01em;
      }
      .estado-badge.grande {
        font-size: 1.05rem;
        padding: 0.45em 1em;
        letter-spacing: 0;
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BadgeEstadoComponent {
  /** Código técnico del estado (nueva, revisada, alta, ...). */
  readonly valor = input<string | null | undefined>(null);

  /** Texto legible que entrega la API; si no viene, se deriva del código. */
  readonly label = input<string | null | undefined>(null);

  readonly texto = computed(() => {
    const etiqueta = this.label();
    if (etiqueta) return etiqueta;

    const valor = this.valor();
    if (!valor) return '—';

    return valor
      .replace(/_/g, ' ')
      .replace(/^./, caracter => caracter.toUpperCase());
  });

  /** Versión grande, para donde el estado es lo principal (la cabecera del detalle de una propuesta). */
  readonly grande = input(false);

  readonly clase = computed(() => `estado-${this.valor() ?? 'null'}${this.grande() ? ' grande' : ''}`);
}
