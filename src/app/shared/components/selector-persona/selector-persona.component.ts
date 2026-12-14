import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PersonaActiva } from '../../../core/models/gestion.model';
import { PersonaService } from '../../../core/services/persona.service';

/**
 * Autocompletar de todo el personal activo (líder de una propuesta o de un proyecto). Muestra nombre y cargo de
 * cada persona y avisa cuando no tiene correo: sin correo no recibe los avisos de Slack (tanda 3 §3.4).
 */
@Component({
  selector: 'app-selector-persona',
  imports: [FormsModule],
  template: `
    <div class="selector-persona position-relative">
      <input type="search" class="form-control form-control-sm" autocomplete="off"
             [placeholder]="placeholder()" [attr.aria-label]="placeholder()"
             [ngModel]="texto()" (ngModelChange)="escribir($event)" (focus)="abierto.set(resultados().length > 0)">
      @if (abierto()) {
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
      }
    </div>
  `,
  styles: [
    `
      .opciones { position: absolute; z-index: 1060; width: 100%; max-height: 16rem; overflow-y: auto; margin-top: 0.15rem; }
      .opciones li { cursor: pointer; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SelectorPersonaComponent {
  private readonly personas = inject(PersonaService);
  private readonly elemento = inject(ElementRef<HTMLElement>);
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  readonly placeholder = input('Buscar por nombre o cédula…');
  readonly seleccionada = output<PersonaActiva>();

  protected readonly texto = signal('');
  protected readonly resultados = signal<PersonaActiva[]>([]);
  protected readonly abierto = signal(false);
  protected readonly cargando = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.temporizador && clearTimeout(this.temporizador));
  }

  protected escribir(valor: string): void {
    this.texto.set(valor);
    if (this.temporizador) clearTimeout(this.temporizador);

    if (valor.trim().length < 2) {
      this.resultados.set([]);
      this.abierto.set(false);
      return;
    }

    this.temporizador = setTimeout(() => {
      this.cargando.set(true);
      this.abierto.set(true);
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
    this.abierto.set(false);
    this.seleccionada.emit(persona);
  }

  /** Vacía el campo (por ejemplo tras aplicar la selección). */
  limpiar(): void {
    this.texto.set('');
    this.resultados.set([]);
    this.abierto.set(false);
  }

  @HostListener('document:click', ['$event'])
  protected cerrarAlHacerClicAfuera(evento: Event): void {
    if (this.abierto() && !this.elemento.nativeElement.contains(evento.target)) {
      this.abierto.set(false);
    }
  }
}
