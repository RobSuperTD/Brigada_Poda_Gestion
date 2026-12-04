import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-tarjeta-estadistica',
  templateUrl: './tarjeta-estadistica.component.html',
  styleUrl: './tarjeta-estadistica.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TarjetaEstadisticaComponent {
  readonly titulo = input.required<string>();
  readonly valor = input<string | number | null>(null);
  readonly icono = input('bi-clipboard-data');
  readonly variante = input<'primary' | 'success' | 'warning' | 'info' | 'secondary'>('primary');
  readonly detalle = input<string | null>(null);
  /** Variante compacta: menos padding y tipografía más pequeña. */
  readonly compacta = input(false);
}
