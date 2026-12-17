import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  CaminoGestion,
  DecisionLiderPayload,
  EstimacionCosteLaboral,
  OrigenLider,
  PersonaActiva,
  RechazoAsignacionPayload
} from '../../../core/models/gestion.model';
import { PerfilService } from '../../../core/services/perfil.service';
import {
  CAMINOS_DECISION,
  JUSTIFICACION_MAXIMO,
  JUSTIFICACION_MINIMO,
  estimacionValida,
  etiquetaCamino,
  justificacionValida,
  textoEstimacionCoste
} from '../../../core/utils/gestion.util';
import { LoaderComponent } from '../loader/loader.component';
import { ModalComponent } from '../modal/modal.component';
import { SelectorPersonaComponent } from '../selector-persona/selector-persona.component';

/**
 * Modal de la decisión del líder (tanda 4 §4). Lo usan el detalle de la propuesta y «Gestionar decisiones».
 *
 * Contenido: la elección de la decisión (eliminar, simplificar, aclarar procedimiento, mantener y, aparte,
 * «Rechazar asignación»), la justificación (obligatoria, de 10 a 2 000 caracteres) y la estimación de coste laboral
 * (obligatoria: personas afectadas y horas al mes por persona). Al rechazar no hay estimación: si el líder llegó por
 * un proyecto, no se elige nuevo líder (la propuesta vuelve a la brigada); si no, se elige uno de la lista de líderes.
 *
 * La confirmación va dentro del propio modal (un segundo paso con el resumen de lo que ocurrirá): no se encadenan
 * dos modales.
 */
@Component({
  selector: 'app-modal-decision-lider',
  imports: [FormsModule, LoaderComponent, ModalComponent, SelectorPersonaComponent],
  template: `
    <app-modal [titulo]="titulo()" [tamano]="'lg'" [bloqueado]="guardando()" (cerrar)="cerrar.emit()">
      @if (paso() === 'formulario') {
        <p class="small text-muted">
          Es su decisión como líder sobre la propuesta #{{ idPropuesta() }}. La justificación y la estimación de coste
          laboral son obligatorias.
        </p>

        <fieldset class="mb-3">
          <legend class="form-label small mb-1">Decisión</legend>
          @for (camino of caminos; track camino) {
            <div class="form-check">
              <input class="form-check-input" type="radio" name="decision-lider" [id]="'dl-' + camino" [value]="camino"
                     [checked]="seleccion() === camino" (change)="elegir(camino)">
              <label class="form-check-label" [for]="'dl-' + camino">{{ etiquetaCamino(camino) }}</label>
            </div>
          }
          <hr class="my-2">
          <div class="form-check">
            <input class="form-check-input" type="radio" name="decision-lider" id="dl-rechazar" value="rechazar"
                   [checked]="esRechazo()" (change)="elegir('rechazar')">
            <label class="form-check-label fw-semibold" for="dl-rechazar">Rechazar asignación</label>
            <div class="form-text">Rechaza la asignación de esta propuesta: no se registra ninguna decisión.</div>
          </div>
        </fieldset>

        <div class="mb-3">
          <label class="form-label small mb-1" for="dl-justificacion">Justificación</label>
          <textarea id="dl-justificacion" class="form-control form-control-sm" rows="3" [maxlength]="2000"
                    placeholder="Por qué decide usted esto…" [ngModel]="justificacion()"
                    (ngModelChange)="justificacion.set($event)"></textarea>
          <div class="form-text d-flex flex-wrap justify-content-between gap-2">
            <span><i class="bi bi-info-circle me-1" aria-hidden="true"></i>No menciones al autor de la propuesta.</span>
            <span [class.text-danger]="!justificacionValida()">
              {{ justificacion().trim().length }} caracteres (entre {{ minimoJustificacion }} y {{ maximoJustificacion }})
            </span>
          </div>
        </div>

        @if (!esRechazo()) {
          <div class="mb-3">
            <div class="fw-semibold small mb-1">Estimación de coste laboral</div>
            <div class="row g-2">
              <div class="col-12 col-md-6">
                <label class="form-label small mb-1" for="dl-personas">Personas afectadas</label>
                <input id="dl-personas" type="number" min="1" step="1" class="form-control form-control-sm"
                       [ngModel]="personas()" (ngModelChange)="personas.set($event)">
                <div class="form-text">Personas que hoy hacen esta actividad o dependen de ella.</div>
              </div>
              <div class="col-12 col-md-6">
                <label class="form-label small mb-1" for="dl-horas">Horas al mes por persona</label>
                <input id="dl-horas" type="number" min="0" step="0.1" class="form-control form-control-sm"
                       [ngModel]="horas()" (ngModelChange)="horas.set($event)">
                <div class="form-text">Horas que cada una de esas personas dedica a la actividad en un mes.</div>
              </div>
            </div>
            @if (totalEstimacion()) {
              <div class="form-text mt-2">Total: {{ textoEstimacion() }}</div>
            }
          </div>
        }

        @if (esRechazo()) {
          @if (origenProyecto()) {
            <div class="alert alert-warning py-2 small mb-3" role="status">
              <i class="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>
              Se quitará el proyecto y la propuesta volverá a la brigada.
            </div>
          } @else {
            <div class="mb-3">
              <label class="form-label small mb-1" for="dl-nuevo-lider">Nuevo líder</label>
              <app-selector-persona idCampo="dl-nuevo-lider" [opciones]="lideresDisponibles()"
                                    placeholder="Buscar un líder por nombre, cargo o cédula…"
                                    (seleccionada)="elegirNuevoLider($event)" (limpiada)="nuevoLider.set(null)" />
              <div class="form-text">El nuevo líder recibe la propuesta y decide sobre ella.</div>
            </div>
          }
        }
      } @else {
        <p class="mb-2 fw-semibold">
          @if (esRechazo()) {
            ¿Rechazar la asignación de la propuesta #{{ idPropuesta() }}?
          } @else {
            ¿Registrar «{{ etiquetaCamino(seleccion()) }}» como su decisión sobre la propuesta #{{ idPropuesta() }}?
          }
        </p>
        <ul class="small text-muted ps-3 mb-0">
          @for (linea of resumen(); track linea) { <li>{{ linea }}</li> }
        </ul>
      }

      <div pie class="d-flex flex-wrap justify-content-between gap-2">
        @if (paso() === 'formulario') {
          <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="guardando()" (click)="cerrar.emit()">Cancelar</button>
          <button type="button" class="btn btn-sm btn-primary" [disabled]="guardando() || !puedeContinuar()" (click)="continuar()">
            @if (guardando()) { <app-loader tamano="xs" class="me-1" /> }Continuar
          </button>
        } @else {
          <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="guardando()" (click)="volver()">Volver</button>
          <button type="button" class="btn btn-sm" [class.btn-primary]="!esRechazo()" [class.btn-danger]="esRechazo()"
                  [disabled]="guardando()" (click)="confirmar()">
            @if (guardando()) { <app-loader tamano="xs" class="me-1" /> }{{ esRechazo() ? 'Rechazar asignación' : 'Registrar decisión' }}
          </button>
        }
      </div>
    </app-modal>
  `,
  styles: [
    `
      .form-check-label { font-size: 0.9rem; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ModalDecisionLiderComponent implements OnInit {
  private readonly perfilService = inject(PerfilService);

  /** Propuesta sobre la que se decide. */
  readonly idPropuesta = input.required<number>();

  /** Cómo llegó el líder a la propuesta: decide si el rechazo lleva nuevo líder o devuelve la propuesta a la brigada. */
  readonly origenLider = input<OrigenLider | null>(null);

  /** Lista de líderes (R-LID-04): de aquí se elige el nuevo líder al rechazar. */
  readonly lideres = input<PersonaActiva[]>([]);

  /** Decisión, justificación y estimación ya registradas por el líder: se precargan para poder cambiarlas. */
  readonly decisionPrevia = input<string | null>(null);
  readonly justificacionPrevia = input<string | null>(null);
  readonly estimacionPrevia = input<EstimacionCosteLaboral | null>(null);

  readonly guardando = input(false);

  /** Se registró la decisión (con su justificación y su estimación). */
  readonly guardar = output<DecisionLiderPayload>();
  /** Se rechazó la asignación (con su justificación y, si aplica, el nuevo líder). */
  readonly rechazar = output<RechazoAsignacionPayload>();
  readonly cerrar = output<void>();

  protected readonly caminos = CAMINOS_DECISION;
  protected readonly etiquetaCamino = etiquetaCamino;
  protected readonly justificacionValida = justificacionValida;
  protected readonly minimoJustificacion = JUSTIFICACION_MINIMO;
  protected readonly maximoJustificacion = JUSTIFICACION_MAXIMO;

  /** La decisión elegida: un camino o «rechazar». */
  protected readonly seleccion = signal<string>('');
  protected readonly justificacion = signal('');
  protected readonly personas = signal<number | null>(null);
  protected readonly horas = signal<number | null>(null);
  protected readonly nuevoLider = signal<string | null>(null);

  /** Paso del modal: el formulario o el resumen de la confirmación. */
  protected readonly paso = signal<'formulario' | 'confirmacion'>('formulario');

  protected readonly esRechazo = computed(() => this.seleccion() === 'rechazar');

  /** El líder llegó por un proyecto: el rechazo devuelve la propuesta a la brigada y no se elige nuevo líder. */
  protected readonly origenProyecto = computed(() => this.origenLider() === 'proyecto');

  /** La lista de líderes sin la persona que decide (no puede seguir siendo su propio líder). */
  protected readonly lideresDisponibles = computed(() => {
    const documento = this.perfilService.perfil()?.documento;
    return this.lideres().filter(lider => !documento || lider.documento !== documento);
  });

  protected readonly estimacionCompleta = computed(() => estimacionValida(this.personas(), this.horas()));

  protected readonly totalEstimacion = computed(() =>
    this.estimacionCompleta() ? { personas: this.personas(), horasMes: this.horas() } : null
  );

  /** El botón «Continuar» se habilita cuando está completo todo lo que pide la decisión elegida. */
  protected readonly puedeContinuar = computed(() => {
    if (!this.seleccion()) return false;
    if (!justificacionValida(this.justificacion())) return false;
    if (this.esRechazo()) return !this.requiereNuevoLider() || !!this.nuevoLider();
    return this.estimacionCompleta();
  });

  /** Al rechazar, el nuevo líder es obligatorio salvo que el líder haya llegado por un proyecto (R-DEC-14). */
  protected readonly requiereNuevoLider = computed(() => this.esRechazo() && !this.origenProyecto());

  ngOnInit(): void {
    const decision = this.decisionPrevia();
    if (decision && decision !== 'rechazar') this.seleccion.set(decision);
    if (this.justificacionPrevia()) this.justificacion.set(this.justificacionPrevia()!);
    this.personas.set(this.estimacionPrevia()?.personas ?? null);
    this.horas.set(this.estimacionPrevia()?.horasMes ?? null);
  }

  protected titulo(): string {
    return this.esRechazo() ? 'Rechazar la asignación' : 'Mi decisión como líder';
  }

  protected elegir(camino: string): void {
    this.seleccion.set(camino);
  }

  protected elegirNuevoLider(persona: PersonaActiva): void {
    this.nuevoLider.set(persona.documento);
  }

  /** La estimación de coste laboral tal como se muestra en pantalla. */
  protected textoEstimacion(): string {
    return textoEstimacionCoste(this.totalEstimacion());
  }

  /** Qué va a pasar, para que la persona lo confirme antes de enviarlo. */
  protected resumen(): string[] {
    if (this.esRechazo()) {
      const lineas = [`Justificación: «${this.justificacion().trim()}».`];
      if (this.origenProyecto()) {
        lineas.push('Se quitará el proyecto y la propuesta volverá a la brigada.');
        lineas.push('La brigada decide a quién se asigna la propuesta.');
      } else {
        lineas.push(`La propuesta pasa a ${this.nombreNuevoLider()}.`);
        lineas.push('Se descartan la decisión, la justificación y la estimación anteriores.');
        lineas.push('El nuevo líder y el responsable reciben el aviso por Slack.');
      }
      return lineas;
    }

    return [
      `Justificación: «${this.justificacion().trim()}».`,
      `Estimación de coste laboral: ${this.textoEstimacion()}.`,
      'Queda en la línea de tiempo y se avisa por Slack a las personas involucradas.',
      'Podrá cambiarla mientras no exista una decisión final.'
    ];
  }

  /** El nombre del nuevo líder, para el resumen de la confirmación. */
  private nombreNuevoLider(): string {
    const documento = this.nuevoLider();
    return this.lideresDisponibles().find(l => l.documento === documento)?.nombre ?? 'el nuevo líder';
  }

  protected continuar(): void {
    if (!this.puedeContinuar()) return;
    this.paso.set('confirmacion');
  }

  protected volver(): void {
    this.paso.set('formulario');
  }

  /** Confirma lo que se va a enviar. */
  protected confirmar(): void {
    const justificacion = this.justificacion().trim();

    if (this.esRechazo()) {
      this.rechazar.emit({
        justificacion,
        documentoNuevoLider: this.requiereNuevoLider() ? this.nuevoLider() : null
      });
      return;
    }

    this.guardar.emit({
      camino: this.seleccion() as CaminoGestion,
      justificacion,
      cantidadPersonas: this.personas()!,
      horasMes: this.horas()!
    });
  }
}
