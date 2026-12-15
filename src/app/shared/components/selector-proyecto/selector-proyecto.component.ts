import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  ViewContainerRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Proyecto } from '../../../core/models/gestion.model';
import { PanelFlotanteService } from '../../../core/services/panel-flotante.service';

/**
 * Selector de proyectos con el mismo aspecto que el de personas: cada opción muestra el nombre del proyecto y, en otra
 * línea, su tipo y su líder. Al hacer clic en el campo se despliega la lista y se filtra mientras se escribe.
 *
 * Con `actual` el campo muestra el proyecto asociado hoy y el cambio se confirma desde fuera (`seleccionado`).
 */
@Component({
  selector: 'app-selector-proyecto',
  imports: [FormsModule],
  template: `
    <input #campo type="search" class="form-control form-control-sm" autocomplete="off" [attr.id]="idCampo()"
           [placeholder]="placeholder()" [attr.aria-label]="placeholder()" [attr.aria-expanded]="abierto()"
           [disabled]="deshabilitado()"
           [ngModel]="texto()" (ngModelChange)="escribir($event, campo)"
           (focus)="desplegar(campo)" (click)="desplegar(campo)" (blur)="alSalir()">

    <ng-template #lista>
      <ul class="list-group shadow-sm opciones" role="listbox">
        @if (permitirNinguno() && mostrarNinguno()) {
          <li class="list-group-item list-group-item-action py-2" role="option" tabindex="0"
              (click)="elegir(null)" (keydown.enter)="elegir(null)">
            <div class="fw-semibold small">Sin proyecto</div>
            <div class="small text-muted">La propuesta no queda asociada a ningún proyecto</div>
          </li>
        }
        @for (proyecto of resultados(); track proyecto.id) {
          <li class="list-group-item list-group-item-action py-2" role="option" tabindex="0"
              (click)="elegir(proyecto)" (keydown.enter)="elegir(proyecto)">
            <div class="fw-semibold small">{{ proyecto.nombre }}</div>
            <div class="small text-muted">
              {{ proyecto.tipoEtiqueta }}@if (proyecto.nombreLider) { · Líder: {{ proyecto.nombreLider }} } @else { · Sin líder }
            </div>
          </li>
        } @empty {
          @if (!(permitirNinguno() && mostrarNinguno())) {
            <li class="list-group-item small text-muted">Sin coincidencias</li>
          }
        }
      </ul>
    </ng-template>
  `,
  styles: [
    `
      .opciones { max-height: 16rem; overflow-y: auto; }
      .opciones li { cursor: pointer; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SelectorProyectoComponent {
  private readonly paneles = inject(PanelFlotanteService);
  private readonly contenedor = inject(ViewContainerRef);
  private readonly id = this.paneles.nuevoId('selector-proyecto');

  private readonly plantilla = viewChild.required<TemplateRef<unknown>>('lista');

  readonly proyectos = input<Proyecto[]>([]);
  readonly placeholder = input('Buscar un proyecto…');
  readonly idCampo = input<string | null>(null);

  /** Identificador del proyecto asociado hoy (`null`: ninguno). Se muestra como valor del campo. */
  readonly actual = input<number | null>(null);

  /** Ofrece la opción «Sin proyecto» (para desasociar). */
  readonly permitirNinguno = input(true);
  readonly deshabilitado = input(false);

  /** Se eligió un proyecto (`null` = «Sin proyecto»). */
  readonly seleccionado = output<Proyecto | null>();

  protected readonly texto = signal('');
  protected readonly resultados = signal<Proyecto[]>([]);
  protected readonly abierto = computed(() => this.paneles.estaAbierto(this.id));
  protected readonly mostrarNinguno = signal(true);

  /** `true` mientras el campo muestra una elección (la actual o la que se acaba de hacer) y no un texto de búsqueda. */
  private hayElegido = false;

  constructor() {
    // Cuando cambia el proyecto asociado (carga inicial o después de guardar) o llega la lista, el campo lo refleja.
    effect(() => {
      this.proyectos();
      this.actual();
      untracked(() => this.restablecer());
    });

    inject(DestroyRef).onDestroy(() => {
      if (this.abierto()) this.paneles.cerrar();
    });
  }

  /** Vuelve a mostrar el proyecto asociado hoy (por ejemplo si se cancela la confirmación del cambio). */
  restablecer(): void {
    const proyecto = this.proyectos().find(p => p.id === this.actual());
    this.texto.set(proyecto?.nombre ?? (this.permitirNinguno() && this.actual() === null ? 'Sin proyecto' : ''));
    this.hayElegido = true;
    this.resultados.set([]);
    this.cerrar();
  }

  protected desplegar(campo: HTMLElement): void {
    this.filtrar(this.hayElegido ? '' : this.texto());
    this.abrir(campo);
  }

  protected escribir(valor: string, campo: HTMLElement): void {
    this.texto.set(valor);
    this.hayElegido = false;
    this.filtrar(valor);
    this.abrir(campo);
  }

  protected elegir(proyecto: Proyecto | null): void {
    this.hayElegido = true;
    this.texto.set(proyecto?.nombre ?? 'Sin proyecto');
    this.cerrar();
    this.seleccionado.emit(proyecto);
  }

  protected alSalir(): void {
    // La lista se elige con el clic, que ocurre después de que el campo pierde el foco: se espera un instante.
    setTimeout(() => {
      if (!this.hayElegido && !this.abierto()) this.restablecer();
    }, 250);
  }

  private filtrar(texto: string): void {
    const buscado = normalizar(texto);
    this.mostrarNinguno.set(!buscado || normalizar('sin proyecto').includes(buscado));
    this.resultados.set(
      this.proyectos().filter(p => !buscado || normalizar(`${p.nombre} ${p.tipoEtiqueta} ${p.nombreLider ?? ''}`).includes(buscado))
    );
  }

  private abrir(campo: HTMLElement): void {
    if (this.abierto()) return;

    this.paneles.abrir(this.id, this.plantilla(), {}, { origen: campo, ancho: Math.max(campo.getBoundingClientRect().width, 288) }, this.contenedor);
  }

  private cerrar(): void {
    if (this.abierto()) this.paneles.cerrar();
  }
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
