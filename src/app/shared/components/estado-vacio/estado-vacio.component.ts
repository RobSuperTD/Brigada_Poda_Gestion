import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-estado-vacio',
  template: `
    <div class="estado-vacio text-center">
      <i class="bi" [class]="icono()"></i>
      <h3 class="h6 mt-3 mb-1">{{ titulo() }}</h3>
      <p class="mb-3">{{ mensaje() }}</p>
      <ng-content />
    </div>
  `,
  styles: [
    `
      .estado-vacio {
        padding: 2.5rem 1rem;
        color: var(--gray-500);
      }

      .estado-vacio i {
        font-size: 2.5rem;
        color: var(--gray-300);
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EstadoVacioComponent {
  readonly titulo = input('Sin registros');
  readonly mensaje = input('No hay informacion para mostrar.');
  readonly icono = input('bi-inbox');
}
