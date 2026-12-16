import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Etiqueta con color para los valores de catálogo (camino, criticidad, proceso,
 * tipo de situación, frecuencia, estado, ...).
 *
 * El texto legible lo entrega la API en el campo `label`; el color se deriva del
 * valor técnico o del tipo de dato, de modo que la tabla se lea de un vistazo.
 */
@Component({
  selector: 'app-badge-valor',
  template: `<span class="badge rounded-pill badge-valor {{ clase() }}">{{ texto() }}</span>`,
  styleUrl: './badge-valor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BadgeValorComponent {
  /** Valor técnico del catálogo (por ejemplo `aclarar_procedimiento`). */
  readonly valor = input<string | null | undefined>(null);

  /** Texto legible que entrega la API. */
  readonly label = input<string | null | undefined>(null);

  /**
   * Tipo de dato: define la paleta con la que se pinta el badge.
   * `estado`, `camino`, `criticidad`, `proceso`, `situacion`, `frecuencia`, `neutro`.
   */
  readonly tipo = input<string>('neutro');

  readonly texto = computed(() => {
    const etiqueta = this.label();
    if (etiqueta) return etiqueta;

    const valor = this.valor();
    if (!valor) return '—';

    return valor
      .replace(/_/g, ' ')
      .replace(/^./, caracter => caracter.toUpperCase());
  });

  readonly clase = computed(() => {
    const valor = (this.valor() ?? '').toLowerCase();
    const tipo = this.tipo().toLowerCase();

    // Some valores have their own semantic color regardless of the type.
    if (tipo === 'estado' || tipo === 'estadoola' || tipo === 'estado_ola') {
      return `estado-${valor || 'null'}`;
    }

    if (tipo === 'criticidad') {
      return `criticidad-${valor || 'null'}`;
    }

    if (tipo === 'camino') {
      return `camino-${valor || 'null'}`;
    }

    if (tipo === 'proceso') {
      return `proceso-${valor || 'null'}`;
    }

    if (tipo === 'situacion') {
      return `situacion-${valor || 'null'}`;
    }

    if (tipo === 'frecuencia') {
      return `frecuencia-${valor || 'null'}`;
    }

    return `tono-${tipo}`;
  });
}
