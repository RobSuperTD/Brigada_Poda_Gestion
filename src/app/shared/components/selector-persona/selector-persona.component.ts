import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  ViewContainerRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PersonaActiva } from '../../../core/models/gestion.model';
import { PanelFlotanteService } from '../../../core/services/panel-flotante.service';
import { PersonaService } from '../../../core/services/persona.service';

/**
 * Autocompletar de todo el personal activo (líder de una propuesta o de un proyecto). Muestra nombre y cargo de
 * cada persona y avisa cuando no tiene correo: sin correo no recibe los avisos de Slack (tanda 3 §3.4).
 * La lista se monta en la capa de superposición (`PanelFlotanteService`) para que no la recorten las tarjetas.
 */
@Component({
  selector: 'app-selector-persona',
  imports: [FormsModule],
  template: `
    <input #campo type="search" class="form-control form-control-sm" autocomplete="off"
           [placeholder]="placeholder()" [attr.aria-label]="placeholder()" [attr.aria-expanded]="abierto()"
           [ngModel]="texto()" (ngModelChange)="escribir($event, campo)">

    <ng-template #lista>
      <ul class="list-group shadow-sm opciones" role="listbox">
        @for (persona of resultados(); track persona.documento) {
          <li class="list-group-item list-group-item-action py-2" role="option" tabindex="0"
              (click)="elegir(persona)" (keydown.enter)="elegir(persona)">
            <div class="fw-semibold small">{{ persona.nombre }}</div>
            <div class="small text-muted">
              {{ persona.cargo || 'Sin cargo' }}@if (persona.area) { · {{ persona.area }} }
              @if (!persona.tieneCorreo) {
                <span class="text-warning ms-1" title="No tiene correo registrado: no recibirá avisos de Slack">
                  <i class="bi bi-exclamation-triangle" aria-hidden="true"></i> sin correo
                </span>
              }
            </div>
          </li>
        } @empty {
          <li class="list-group-item small text-muted">{{ cargando() ? 'Buscando…' : 'Sin coincidencias' }}</li>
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
export class SelectorPersonaComponent {
  private readonly personas = inject(PersonaService);
  private readonly paneles = inject(PanelFlotanteService);
  private readonly contenedor = inject(ViewContainerRef);
  private readonly id = this.paneles.nuevoId('selector-persona');
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  private readonly plantilla = viewChild.required<TemplateRef<unknown>>('lista');

  readonly placeholder = input('Buscar por nombre o cédula…');
  readonly seleccionada = output<PersonaActiva>();

  protected readonly texto = signal('');
  protected readonly resultados = signal<PersonaActiva[]>([]);
  protected readonly cargando = signal(false);
  protected readonly abierto = computed(() => this.paneles.estaAbierto(this.id));

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.temporizador) clearTimeout(this.temporizador);
      if (this.abierto()) this.paneles.cerrar();
    });
  }

  protected escribir(valor: string, campo: HTMLElement): void {
    this.texto.set(valor);
    if (this.temporizador) clearTimeout(this.temporizador);

    if (valor.trim().length < 2) {
      this.resultados.set([]);
      this.cerrarLista();
      return;
    }

    this.temporizador = setTimeout(() => {
      this.cargando.set(true);
      this.abrirLista(campo);
      this.personas.buscar(valor.trim()).subscribe({
        next: respuesta => {
          this.resultados.set(respuesta.items);
          this.cargando.set(false);
        },
        error: () => {
          this.resultados.set([]);
          this.cargando.set(false);
        }
      });
    }, 300);
  }

  protected elegir(persona: PersonaActiva): void {
    this.texto.set(persona.nombre);
    this.cerrarLista();
    this.seleccionada.emit(persona);
  }

  /** Vacía el campo (por ejemplo tras aplicar la selección). */
  limpiar(): void {
    this.texto.set('');
    this.resultados.set([]);
    this.cerrarLista();
  }

  private abrirLista(campo: HTMLElement): void {
    if (this.abierto()) return;

    this.paneles.abrir(
      this.id,
      this.plantilla(),
      {},
      { origen: campo, ancho: Math.max(campo.getBoundingClientRect().width, 288) },
      this.contenedor
    );
  }

  private cerrarLista(): void {
    if (this.abierto()) this.paneles.cerrar();
  }
}
