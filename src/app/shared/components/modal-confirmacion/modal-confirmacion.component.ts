import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { LoaderComponent } from '../loader/loader.component';
import { ModalComponent } from '../modal/modal.component';

/**
 * Confirmación de una acción que no se puede deshacer (o que avisa a otras personas): una pregunta, el detalle de lo que
 * va a pasar y los botones «Cancelar» y de confirmación. Es el mismo modal en toda la aplicación.
 *
 * El contenido proyectado se muestra bajo la pregunta (por ejemplo, una lista con las consecuencias).
 */
@Component({
  selector: 'app-modal-confirmacion',
  imports: [ModalComponent, LoaderComponent],
  template: `
    <app-modal [titulo]="titulo()" [bloqueado]="guardando()" (cerrar)="cancelar.emit()">
      <div class="d-flex gap-3">
        <span class="confirmacion-icono" [class.peligro]="peligro()" aria-hidden="true">
          <i class="bi" [class]="icono()"></i>
        </span>
        <div class="flex-grow-1">
          <p class="mb-2">{{ mensaje() }}</p>
          <ng-content />
        </div>
      </div>
      <div pie class="d-flex gap-2">
        <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="guardando()" (click)="cancelar.emit()">Cancelar</button>
        <button type="button" class="btn btn-sm" [class.btn-primary]="!peligro()" [class.btn-danger]="peligro()" [disabled]="guardando() || confirmarDeshabilitado()"
                (click)="confirmar.emit()">
          @if (guardando()) { <app-loader tamano="xs" class="me-1" /> }{{ textoConfirmar() }}
        </button>
      </div>
    </app-modal>
  `,
  styles: [
    `
      .confirmacion-icono {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 2.5rem;
        height: 2.5rem;
        border-radius: 50%;
        font-size: 1.25rem;
        background: var(--accent-100);
        color: var(--accent-700);
      }
      .confirmacion-icono.peligro {
        background: var(--danger-light);
        color: var(--danger-dark);
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ModalConfirmacionComponent {
  readonly titulo = input.required<string>();
  readonly mensaje = input.required<string>();
  readonly textoConfirmar = input('Confirmar');
  readonly icono = input('bi-question-circle');

  /** Acción destructiva: el botón de confirmar va en rojo. */
  readonly peligro = input(false);
  readonly guardando = input(false);

  /** El botón de confirmar no se puede pulsar (p. ej. falta un dato del formulario del modal). */
  readonly confirmarDeshabilitado = input(false);

  readonly confirmar = output<void>();
  readonly cancelar = output<void>();
}
