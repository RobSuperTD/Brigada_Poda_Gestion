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
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BadgeEstadoComponent {
  readonly valor = input<string | null>(null);

  readonly texto = computed(() => {
    const valor = this.valor();
    if (!valor) return '—';
    return valor
      .replace(/_/g, ' ')
      .replace(/^./, caracter => caracter.toUpperCase());
  });

  readonly clase = computed(() => `estado-${this.valor() ?? 'null'}`);
}
