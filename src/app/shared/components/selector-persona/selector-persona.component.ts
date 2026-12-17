import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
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

/** Una persona elegible: lo mínimo es el documento y el nombre (los miembros de la brigada no traen si tienen correo). */
export type OpcionPersona = Omit<PersonaActiva, 'tieneCorreo'> & { tieneCorreo?: boolean };
import { PanelFlotanteService } from '../../../core/services/panel-flotante.service';
import { PersonaService } from '../../../core/services/persona.service';
import { LoaderComponent } from '../loader/loader.component';

/**
 * Selector de personas con búsqueda. Muestra nombre y cargo de cada persona y avisa cuando no tiene correo: sin correo
 * no recibe los avisos de Slack (tanda 3 §3.4). Dos modos:
 * <ul>
 *   <li><b>Con `opciones`</b> (por ejemplo los miembros de la brigada o la lista de líderes): la lista ya viene poblada, se despliega al hacer
 *   clic y se filtra mientras se escribe (por nombre, cargo, área, subárea o cédula).</li>
 *   <li><b>Sin `opciones`</b> (todo el personal activo, unas 3 500 personas): se busca en el servidor a partir de dos letras.</li>
 * </ul>
 * La lista se monta en la capa de superposición (`PanelFlotanteService`) para que no la recorten las tarjetas.
 */
@Component({
  selector: 'app-selector-persona',
  imports: [FormsModule, LoaderComponent],
  template: `
    <input #campo type="search" class="form-control form-control-sm" autocomplete="off" [attr.id]="idCampo()"
           [placeholder]="placeholder()" [attr.aria-label]="placeholder()" [attr.aria-expanded]="abierto()"
           [disabled]="deshabilitado()"
           [ngModel]="texto()" (ngModelChange)="escribir($event, campo)"
           (focus)="desplegar(campo)" (click)="desplegar(campo)" (blur)="alSalir()">

    <ng-template #lista>
      <ul class="list-group shadow-sm opciones" role="listbox">
        @for (persona of resultados(); track persona.documento) {
          <li class="list-group-item list-group-item-action py-2" role="option" tabindex="0"
              (click)="elegir(persona)" (keydown.enter)="elegir(persona)">
            <div class="fw-semibold small">{{ persona.nombre }}</div>
            <div class="small text-muted">
              {{ persona.cargo || 'Sin cargo' }}@if (persona.area) { · {{ persona.area }} }
              @if (persona.tieneCorreo === false) {
                <span class="text-warning ms-1" title="No tiene correo registrado: no recibirá avisos de Slack">
                  <i class="bi bi-exclamation-triangle" aria-hidden="true"></i> sin correo
                </span>
              }
            </div>
          </li>
        } @empty {
          <li class="list-group-item small text-muted">
            @if (cargando()) { <app-loader tamano="xs" texto="Buscando…" /> } @else { Sin coincidencias }
          </li>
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

  /** `id` del campo de texto, para enlazarlo con su `<label>`. */
  readonly idCampo = input<string | null>(null);

  /** Lista ya poblada (se filtra en el cliente). Sin ella, se busca en el servidor. */
  readonly opciones = input<OpcionPersona[] | null>(null);

  /**
   * La persona asignada hoy: el campo la muestra como valor y se puede cambiar por otra. Si se escribe y se sale sin elegir,
   * vuelve a mostrar a esta persona. Sin ella (`null`) el campo parte vacío.
   */
  readonly actual = input<{ documento?: string | null; nombre?: string | null } | null | undefined>(null);

  /** No se puede cambiar (queda como solo lectura, con el valor actual). */
  readonly deshabilitado = input(false);

  readonly seleccionada = output<PersonaActiva>();

  /** Se vació el campo después de haber elegido a alguien (por ejemplo, para volver a «Yo»). */
  readonly limpiada = output<void>();

  protected readonly texto = signal('');
  protected readonly resultados = signal<OpcionPersona[]>([]);
  private elegida: OpcionPersona | null = null;
  protected readonly cargando = signal(false);
  protected readonly abierto = computed(() => this.paneles.estaAbierto(this.id));

  constructor() {
    // Cuando cambia la persona asignada (carga inicial o después de guardar), el campo la refleja.
    effect(() => {
      const actual = this.actual();
      this.elegida = actual?.nombre ? ({ documento: actual.documento ?? '', nombre: actual.nombre } as OpcionPersona) : null;
      this.texto.set(actual?.nombre ?? '');
    });

    inject(DestroyRef).onDestroy(() => {
      if (this.temporizador) clearTimeout(this.temporizador);
      if (this.abierto()) this.paneles.cerrar();
    });
  }

  /** Con lista propia, al entrar al campo se despliegan todas las opciones (o las que coinciden con lo escrito). */
  protected desplegar(campo: HTMLElement): void {
    if (this.opciones() === null) return;

    this.resultados.set(this.filtrar(this.elegida ? '' : this.texto()));
    this.abrirLista(campo);
  }

  protected escribir(valor: string, campo: HTMLElement): void {
    this.texto.set(valor);
    if (this.temporizador) clearTimeout(this.temporizador);

    if (this.elegida && valor !== this.elegida.nombre) {
      this.elegida = null;
      if (!valor.trim()) this.limpiada.emit();
    }

    if (this.opciones() !== null) {
      this.resultados.set(this.filtrar(valor));
      this.abrirLista(campo);
      return;
    }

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

  protected elegir(persona: OpcionPersona): void {
    this.elegida = persona;
    this.texto.set(persona.nombre);
    this.cerrarLista();
    this.seleccionada.emit({ ...persona, tieneCorreo: persona.tieneCorreo ?? true });
  }

  /** Vuelve a mostrar a la persona asignada hoy (por ejemplo si se cancela la confirmación del cambio). */
  restablecer(): void {
    const actual = this.actual();
    this.elegida = actual?.nombre ? ({ documento: actual.documento ?? '', nombre: actual.nombre } as OpcionPersona) : null;
    this.texto.set(actual?.nombre ?? '');
    this.resultados.set([]);
    this.cerrarLista();
  }

  /** Al salir del campo sin haber elegido a nadie, vuelve a la persona asignada (si la hay). */
  protected alSalir(): void {
    if (!this.actual()?.nombre) return;

    // La lista se elige con el clic, que ocurre después de que el campo pierde el foco: se espera un instante.
    setTimeout(() => {
      if (!this.elegida && !this.abierto()) this.restablecer();
    }, 250);
  }

  /** Vacía el campo (por ejemplo tras aplicar la selección). */
  limpiar(): void {
    this.elegida = null;
    this.texto.set('');
    this.resultados.set([]);
    this.cerrarLista();
  }

  /** Filtra la lista propia por nombre, cargo, área, subárea o cédula, sin distinguir mayúsculas ni tildes. */
  private filtrar(texto: string): OpcionPersona[] {
    const buscado = normalizar(texto);
    return (this.opciones() ?? []).filter(p =>
      !buscado ||
      normalizar(`${p.nombre} ${p.cargo ?? ''} ${p.area ?? ''} ${p.subarea ?? ''} ${p.documento ?? ''}`).includes(buscado)
    );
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

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
