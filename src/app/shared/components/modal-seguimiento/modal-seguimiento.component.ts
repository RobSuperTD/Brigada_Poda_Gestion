import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Seguimiento } from '../../../core/models/gestion.model';
import { BadgeEstadoComponent } from '../badge-estado/badge-estado.component';
import { LoaderComponent } from '../loader/loader.component';
import { ModalComponent } from '../modal/modal.component';

export type ResolucionSeguimiento = { estado: 'realizado' | 'cancelado'; resultado: string | null };

/**
 * Modal de un seguimiento: muestra su información y permite marcarlo como realizado (con una nota de resultado) o
 * cancelarlo (con el motivo). Se abre ya en uno de los dos pasos (`modo`) o en el resumen, para elegir. El líder
 * (permiso 924 sin 923) lo ve en solo lectura: no puede crear, reprogramar ni resolver seguimientos (R-SEG-06).
 */
@Component({
  selector: 'app-modal-seguimiento',
  imports: [DatePipe, FormsModule, ModalComponent, BadgeEstadoComponent, LoaderComponent],
  template: `
    <app-modal [titulo]="titulo()" [bloqueado]="guardando()" (cerrar)="cerrar.emit()">
      <dl class="row mb-0 dato">
        <div class="col-12">
          <dt>Seguimiento</dt>
          <dd class="fw-semibold">{{ seguimiento().titulo }}
            <app-badge-estado [valor]="seguimiento().estado" [label]="etiqueta(seguimiento().estado)" class="ms-1" />
          </dd>
        </div>
        <div class="col-6">
          <dt>Propuesta</dt>
          <dd>{{ seguimiento().idPropuesta ? '#' + seguimiento().idPropuesta : '—' }}</dd>
        </div>
        <div class="col-6"><dt>Fecha</dt><dd>{{ seguimiento().fechaProgramada | date: 'dd/MM/yyyy HH:mm' }}</dd></div>
        @if (!soloLectura()) {
          <div class="col-12"><dt>Responsable</dt><dd>{{ seguimiento().nombreResponsable || seguimiento().documentoResponsable || 'Sin responsable' }}</dd></div>
        }
        <div class="col-12"><dt>Involucra al líder</dt><dd>{{ seguimiento().incluyeLider ? 'Sí' : 'No' }}</dd></div>
        @if (seguimiento().descripcion) {
          <div class="col-12"><dt>Descripción</dt><dd>{{ seguimiento().descripcion }}</dd></div>
        }
        @if (seguimiento().resultado) {
          <div class="col-12"><dt>Resultado</dt><dd>{{ seguimiento().resultado }}</dd></div>
        }
      </dl>

      @if (modo(); as m) {
        <hr class="my-3">
        <label class="form-label small" for="seg-modal-nota">{{ m === 'realizado' ? 'Nota de resultado (opcional)' : 'Motivo de la cancelación (opcional)' }}</label>
        <textarea id="seg-modal-nota" class="form-control form-control-sm" rows="3" maxlength="4000" [(ngModel)]="nota"
                  [placeholder]="m === 'realizado' ? 'Qué se acordó o se logró…' : 'Por qué se cancela…'"></textarea>
        @if (m === 'cancelado') {
          <p class="form-text mb-0">El seguimiento cancelado no se puede volver a programar.</p>
        }
      }

      <div pie class="d-flex flex-wrap justify-content-end gap-2">
        @if (soloLectura()) {
          <button type="button" class="btn btn-sm btn-outline-secondary" (click)="cerrar.emit()">Cerrar</button>
        } @else if (seguimiento().estado !== 'programado') {
          <button type="button" class="btn btn-sm btn-outline-secondary" (click)="cerrar.emit()">Cerrar</button>
        } @else if (!modo()) {
          <button type="button" class="btn btn-sm btn-outline-secondary" (click)="cerrar.emit()">Cerrar</button>
          <button type="button" class="btn btn-sm btn-outline-danger" (click)="elegir('cancelado')">Cancelar seguimiento</button>
          <button type="button" class="btn btn-sm btn-primary" (click)="elegir('realizado')">Marcar realizado</button>
        } @else {
          <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="guardando()" (click)="volver()">Volver</button>
          <button type="button" class="btn btn-sm" [class.btn-primary]="modo() === 'realizado'" [class.btn-danger]="modo() === 'cancelado'"
                  [disabled]="guardando()" (click)="resolver.emit({ estado: modo()!, resultado: nota.trim() || null })">
            @if (guardando()) { <app-loader tamano="xs" class="me-1" /> }{{ modo() === 'realizado' ? 'Marcar realizado' : 'Cancelar seguimiento' }}
          </button>
        }
      </div>
    </app-modal>
  `,
  styles: [
    `
      .dato dt { font-size: 0.75rem; color: var(--text-muted); font-weight: 500; }
      .dato dd { margin-bottom: 0.6rem; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ModalSeguimientoComponent implements OnInit {
  readonly seguimiento = input.required<Seguimiento>();

  /** Paso con el que se abre: ya elegido (desde los botones «Realizado» / «Cancelar») o `null` para elegir en el modal. */
  readonly modoInicial = input<'realizado' | 'cancelado' | null>(null);
  readonly guardando = input(false);

  /** Solo lectura: el líder ve el seguimiento pero no lo gestiona (R-SEG-06). */
  readonly soloLectura = input(false);

  readonly cerrar = output<void>();
  readonly resolver = output<ResolucionSeguimiento>();

  protected readonly modo = signal<'realizado' | 'cancelado' | null>(null);
  protected nota = '';

  ngOnInit(): void {
    this.modo.set(this.modoInicial());
  }

  protected titulo(): string {
    const m = this.modo();
    return m === 'realizado' ? 'Marcar el seguimiento como realizado' : m === 'cancelado' ? 'Cancelar el seguimiento' : 'Seguimiento';
  }

  protected etiqueta(estado: string): string {
    return estado === 'programado' ? 'Programado' : estado === 'realizado' ? 'Realizado' : 'Cancelado';
  }

  protected elegir(modo: 'realizado' | 'cancelado'): void {
    this.nota = '';
    this.modo.set(modo);
  }

  protected volver(): void {
    this.modo.set(null);
  }
}
