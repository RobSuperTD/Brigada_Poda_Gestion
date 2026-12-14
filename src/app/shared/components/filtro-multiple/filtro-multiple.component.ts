import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewContainerRef,
  computed,
  inject,
  input,
  output,
  viewChild
} from '@angular/core';

import { PanelFlotanteService } from '../../../core/services/panel-flotante.service';

export interface OpcionFiltroMultiple {
  valor: string;
  etiqueta: string;
}

/**
 * Filtro de selección múltiple en un desplegable con casillas (estado, decisiones, responsable, proyectos…).
 * El panel se monta en la capa de superposición (`PanelFlotanteService`): así no lo recorta el
 * `overflow: hidden` de las tarjetas y queda por encima de las tablas.
 */
@Component({
  selector: 'app-filtro-multiple',
  template: `
    <button #origen type="button"
            class="btn btn-sm btn-outline-secondary w-100 text-start d-flex justify-content-between align-items-center gap-2"
            [class.activo]="seleccion().length > 0" (click)="alternarPanel(origen)"
            [attr.aria-expanded]="abierto()" aria-haspopup="listbox">
      <span class="text-truncate">{{ titulo() }}@if (seleccion().length) { <span class="badge text-bg-primary ms-1">{{ seleccion().length }}</span> }</span>
      <i class="bi" [class.bi-chevron-down]="!abierto()" [class.bi-chevron-up]="abierto()" aria-hidden="true"></i>
    </button>

    <ng-template #panel>
      <div class="filtro-panel card shadow-sm" role="listbox" [attr.aria-label]="titulo()">
        <div class="filtro-lista">
          @for (opcion of opciones(); track opcion.valor) {
            <label class="d-flex align-items-center gap-2 px-3 py-1 mb-0">
              <input type="checkbox" class="form-check-input mt-0" [checked]="seleccion().includes(opcion.valor)"
                     (change)="alternar(opcion.valor)">
              <span class="small">{{ opcion.etiqueta }}</span>
            </label>
          } @empty {
            <div class="px-3 py-2 small text-muted">Sin opciones</div>
          }
        </div>
        @if (seleccion().length) {
          <button type="button" class="btn btn-sm btn-link" (click)="limpiar()">Limpiar</button>
        }
      </div>
    </ng-template>
  `,
  styles: [
    `
      .activo { border-color: var(--primary-500); color: var(--primary-700); }
      .filtro-panel { width: 100%; min-width: 14rem; }
      .filtro-lista { max-height: 15rem; overflow-y: auto; padding: 0.25rem 0; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FiltroMultipleComponent {
  private readonly paneles = inject(PanelFlotanteService);
  private readonly contenedor = inject(ViewContainerRef);
  private readonly id = this.paneles.nuevoId('filtro-multiple');

  readonly titulo = input.required<string>();
  readonly opciones = input<OpcionFiltroMultiple[]>([]);
  readonly seleccion = input<string[]>([]);
  readonly cambio = output<string[]>();

  private readonly plantilla = viewChild.required<TemplateRef<unknown>>('panel');

  protected readonly abierto = computed(() => this.paneles.estaAbierto(this.id));

  protected alternarPanel(origen: HTMLElement): void {
    if (this.abierto()) {
      this.paneles.cerrar();
      return;
    }

    // El panel se queda abierto al marcar: se pueden elegir varias opciones.
    this.paneles.abrir(
      this.id,
      this.plantilla(),
      {},
      { origen, ancho: Math.max(origen.getBoundingClientRect().width, 224) },
      this.contenedor
    );
  }

  protected alternar(valor: string): void {
    const actual = this.seleccion();
    this.cambio.emit(actual.includes(valor) ? actual.filter(v => v !== valor) : [...actual, valor]);
  }

  protected limpiar(): void {
    this.cambio.emit([]);
  }
}
