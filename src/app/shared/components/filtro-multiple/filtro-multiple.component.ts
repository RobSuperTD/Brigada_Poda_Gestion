import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';

export interface OpcionFiltroMultiple {
  valor: string;
  etiqueta: string;
}

/** Filtro de selección múltiple en un desplegable con casillas (estado, decisiones, responsable, proyectos…). */
@Component({
  selector: 'app-filtro-multiple',
  template: `
    <div class="filtro-multiple">
      <button type="button" class="btn btn-sm btn-outline-secondary w-100 text-start d-flex justify-content-between align-items-center gap-2"
              [class.activo]="seleccion().length > 0" (click)="abierto.set(!abierto())"
              [attr.aria-expanded]="abierto()" aria-haspopup="listbox">
        <span class="text-truncate">{{ titulo() }}@if (seleccion().length) { <span class="badge text-bg-primary ms-1">{{ seleccion().length }}</span> }</span>
        <i class="bi" [class.bi-chevron-down]="!abierto()" [class.bi-chevron-up]="abierto()" aria-hidden="true"></i>
      </button>
      @if (abierto()) {
        <div class="filtro-panel card shadow-sm" role="listbox" [attr.aria-label]="titulo()">
          <div class="filtro-lista">
            @for (opcion of opciones(); track opcion.valor) {
              <label class="form-check d-flex align-items-center gap-2 px-3 py-1 mb-0">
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
      }
    </div>
  `,
  styles: [
    `
      .filtro-multiple { position: relative; }
      .filtro-multiple .activo { border-color: var(--primary-500); color: var(--primary-700); }
      .filtro-panel { position: absolute; z-index: 1050; min-width: 14rem; margin-top: 0.25rem; }
      .filtro-lista { max-height: 15rem; overflow-y: auto; padding: 0.25rem 0; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FiltroMultipleComponent {
  private readonly elemento = inject(ElementRef<HTMLElement>);

  readonly titulo = input.required<string>();
  readonly opciones = input<OpcionFiltroMultiple[]>([]);
  readonly seleccion = input<string[]>([]);
  readonly cambio = output<string[]>();

  protected readonly abierto = signal(false);

  protected alternar(valor: string): void {
    const actual = this.seleccion();
    this.cambio.emit(actual.includes(valor) ? actual.filter(v => v !== valor) : [...actual, valor]);
  }

  protected limpiar(): void {
    this.cambio.emit([]);
  }

  @HostListener('document:click', ['$event'])
  protected cerrarAlHacerClicAfuera(evento: Event): void {
    if (this.abierto() && !this.elemento.nativeElement.contains(evento.target)) {
      this.abierto.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected cerrarConEscape(): void {
    this.abierto.set(false);
  }
}
