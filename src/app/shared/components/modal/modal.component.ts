import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

let contador = 0;

/**
 * Modal estándar de la aplicación: el mismo marco (cabecera, cuerpo y pie), tamaños y estilos en todas las pantallas.
 *
 * Uso:
 * ```html
 * <app-modal titulo="Nuevo tipo de proyecto" (cerrar)="cerrar()">
 *   …cuerpo…
 *   <div pie> …botones… </div>
 * </app-modal>
 * ```
 * Se cierra con la «x» o al hacer clic fuera, salvo que `bloqueado` esté activo (hay una operación en curso).
 */
@Component({
  selector: 'app-modal',
  template: `
    <div class="modal d-block" tabindex="-1" role="dialog" aria-modal="true" [attr.aria-labelledby]="idTitulo" (click)="pedirCerrar()">
      <div class="modal-dialog modal-dialog-centered" [class.modal-sm]="tamano() === 'sm'" [class.modal-lg]="tamano() === 'lg'"
           (click)="$event.stopPropagation()">
        <div class="modal-content">
          <div class="modal-header">
            <h2 class="modal-title h6 mb-0" [id]="idTitulo">{{ titulo() }}</h2>
            <button type="button" class="btn-close" [disabled]="bloqueado()" (click)="pedirCerrar()" aria-label="Cerrar"></button>
          </div>
          <div class="modal-body">
            <ng-content />
          </div>
          <div class="modal-footer">
            <ng-content select="[pie]" />
          </div>
        </div>
      </div>
    </div>
    <div class="modal-backdrop show"></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ModalComponent {
  readonly titulo = input.required<string>();
  readonly tamano = input<'sm' | 'md' | 'lg'>('md');

  /** Impide cerrarlo mientras hay una operación en curso. */
  readonly bloqueado = input(false);

  readonly cerrar = output<void>();

  protected readonly idTitulo = `modal-titulo-${++contador}`;

  protected pedirCerrar(): void {
    if (!this.bloqueado()) this.cerrar.emit();
  }
}
