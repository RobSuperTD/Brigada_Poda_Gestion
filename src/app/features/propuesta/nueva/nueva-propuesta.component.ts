import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';

import { CatalogoItem } from '../../../core/models/catalogo.model';
import { CrearPropuestaPayload } from '../../../core/models/propuesta.model';
import { CatalogoService } from '../../../core/services/catalogo.service';
import { PropuestaService } from '../../../core/services/propuesta.service';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';

type PasoFormulario = 1 | 2 | 3 | 4;

@Component({
  selector: 'app-nueva-propuesta',
  imports: [LoaderComponent, ReactiveFormsModule, DecimalPipe],
  templateUrl: './nueva-propuesta.component.html',
  styleUrl: './nueva-propuesta.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NuevaPropuestaComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly propuestaService = inject(PropuestaService);
  private readonly catalogoService = inject(CatalogoService);

  readonly paso = signal<PasoFormulario>(1);
  readonly guardando = signal(false);
  readonly tiposSituacion = signal<CatalogoItem[]>([]);
  readonly frecuencias = signal<CatalogoItem[]>([]);
  readonly controles = signal<CatalogoItem[]>([]);
  readonly herramientas = signal<CatalogoItem[]>([]);
  readonly afectaciones = signal<CatalogoItem[]>([]);
  readonly caminos = signal<CatalogoItem[]>([]);

  readonly formulario: FormGroup = this.fb.group({
    actividadProceso: ['', [Validators.required, Validators.maxLength(400)]],
    tipoSituacionId: ['0', [Validators.required]],
    quePasa: ['', [Validators.required, Validators.maxLength(4000)]],
    frecuenciaId: ['0', [Validators.required]],
    veces: [1, [Validators.required, Validators.min(0.0001)]],
    minutosPorVez: [null, [Validators.required, Validators.min(0.0001)]],
    eventosAlMes: [null],
    personas: [1, [Validators.required, Validators.min(1)]],
    afectacionIds: [[], [Validators.required]],
    otrasAreasInvolucradas: [''],
    herramientaIds: [[]],
    controlId: ['0'],
    caminoSugeridoId: ['0'],
    ideaMejora: ['', [Validators.maxLength(400)]]
  });

  /** Caminos sugeridos (excluye los decididos por el Comite). */
  readonly caminosSugeridos = computed(() => this.caminos().filter(c => c.tipo === 'sugerido'));

  /** Afectaciones marcadas por el colaborador. */
  readonly afectacionesSeleccionadas = signal<number[]>([]);

  /** Herramientas marcadas por el colaborador. */
  readonly herramientasSeleccionadas = signal<number[]>([]);

  /** Marca o desmarca una afectacion. */
  protected alternarAfectacion(id: number): void {
    this.afectacionesSeleccionadas.update(actuales =>
      actuales.includes(id) ? actuales.filter(item => item !== id) : [...actuales, id]);
  }

  /** Marca o desmarca una herramienta. */
  protected alternarHerramienta(id: number): void {
    this.herramientasSeleccionadas.update(actuales =>
      actuales.includes(id) ? actuales.filter(item => item !== id) : [...actuales, id]);
  }

  /**
   * Valor actual del formulario como senal: los calculos en vivo (factor y horas) deben
   * recalcularse en cada pulsacion de teclado.
   */
  private readonly valores = toSignal(this.formulario.valueChanges, {
    initialValue: this.formulario.getRawValue()
  });

  /** Factor mensual calculado en vivo (misma regla del backend: R-CALC). */
  readonly factorMensual = computed(() => {
    const frecuencia = this.frecuencias().find(
      f => String(f.id) === String(this.valores().frecuenciaId)
    )?.valor;

    switch (frecuencia) {
      case 'diaria':
        return 22;
      case 'semanal':
        return 4.33;
      case 'por_eventos':
        return Number(this.valores().eventosAlMes ?? 1);
      default:
        return 1;
    }
  });

  readonly horasMes = computed(() => {
    const minutos = Number(this.valores().minutosPorVez ?? 0);
    const veces = Number(this.valores().veces ?? 0);
    const personas = Number(this.valores().personas ?? 0);
    if (!minutos || !veces || !personas) return 0;
    return ((minutos * veces * this.factorMensual()) / 60) * personas;
  });

  readonly horasAnio = computed(() => this.horasMes() * 12);

  constructor() {
    // Cuando llegan los catalogos se reaplica el valor de los selectores.
    // El effect se crea en el constructor para disposer de contexto de inyeccion.
    effect(() => {
      this.tiposSituacion();
      this.frecuencias();
      this.controles();
      this.caminos();
      untracked(() => this.reseleccionarValores());
    });
  }

  ngOnInit(): void {
    this.cargarCatalogos();
  }

  private cargarCatalogos(): void {
    const cargar = <T>(tipo: string, destino: (items: CatalogoItem[]) => void): void => {
      this.catalogoService.listar(tipo as never).subscribe({
        next: items => destino(items as CatalogoItem[])
      });
    };

    cargar('tiposituacion', items => this.tiposSituacion.set(items));
    cargar('frecuencia', items => this.frecuencias.set(items));
    cargar('control', items => this.controles.set(items));
    cargar('herramienta', items => this.herramientas.set(items));
    cargar('afectacion', items => this.afectaciones.set(items));
    cargar('camino', items => this.caminos.set(items));
  }

  /**
   * Vuelve a aplicar el valor de los selectores cuando llegan los catalogos.
   * Los <option> se crean despues de que el formulario tenga su valor: sin esto Angular
   * no puede resolver la seleccion y el <select> se ve en blanco.
   */
  private reseleccionarValores(): void {
    for (const control of ['tipoSituacionId', 'frecuenciaId', 'controlId', 'caminoSugeridoId']) {
      const valor = this.formulario.controls[control].value;
      this.formulario.controls[control].setValue(valor);
    }
  }

  protected esFrecuenciaEventos(): boolean {
    const frecuencia = this.frecuencias().find(
      f => String(f.id) === String(this.valores().frecuenciaId)
    )?.valor;
    return frecuencia === 'por_eventos';
  }

  protected pasoValido(paso: PasoFormulario): boolean {
    switch (paso) {
      case 1:
        return (
          this.formulario.controls['actividadProceso'].valid &&
          this.formulario.controls['tipoSituacionId'].valid &&
          this.formulario.controls['quePasa'].valid
        );
      case 2:
        return (
          this.formulario.controls['frecuenciaId'].valid &&
          this.formulario.controls['veces'].valid &&
          this.formulario.controls['minutosPorVez'].valid &&
          this.formulario.controls['personas'].valid &&
          (!this.esFrecuenciaEventos() || !!this.formulario.controls['eventosAlMes'].value)
        );
      case 3:
        return this.afectacionesSeleccionadas().length > 0;
      default:
        return true;
    }
  }

  protected avanzar(): void {
    const actual = this.paso();
    if (!this.pasoValido(actual)) {
      this.formulario.markAllAsTouched();
      return;
    }

    if (actual < 4) {
      this.paso.set((actual + 1) as PasoFormulario);
    } else {
      this.guardar();
    }
  }

  protected retroceder(): void {
    const actual = this.paso();
    if (actual > 1) {
      this.paso.set((actual - 1) as PasoFormulario);
    }
  }

  protected irAPaso(paso: PasoFormulario): void {
    if (paso <= this.paso()) {
      this.paso.set(paso);
    }
  }

  protected guardar(borrador = false): void {
    if (this.guardando()) return;

    this.formulario.markAllAsTouched();
    if (!this.pasoValido(4)) {
      this.paso.set(4);
      return;
    }

    const valor = this.formulario.getRawValue();
    const payload: CrearPropuestaPayload = {
      actividadProceso: valor.actividadProceso,
      tipoSituacionId: valor.tipoSituacionId && valor.tipoSituacionId !== '0' ? Number(valor.tipoSituacionId) : null,
      quePasa: valor.quePasa,
      frecuenciaId: valor.frecuenciaId && valor.frecuenciaId !== '0' ? Number(valor.frecuenciaId) : null,
      veces: valor.veces ?? null,
      minutosPorVez: valor.minutosPorVez ?? null,
      eventosAlMes: valor.eventosAlMes ?? null,
      personas: valor.personas ?? null,
      controlId: valor.controlId && valor.controlId !== '0' ? Number(valor.controlId) : null,
      otrasAreasInvolucradas: valor.otrasAreasInvolucradas || null,
      caminoSugeridoId: valor.caminoSugeridoId && valor.caminoSugeridoId !== '0' ? Number(valor.caminoSugeridoId) : null,
      ideaMejora: valor.ideaMejora || null,
      herramientaIds: this.herramientasSeleccionadas().map(Number),
      afectacionIds: this.afectacionesSeleccionadas().map(Number),
      borrador
    };

    this.guardando.set(true);

    this.propuestaService.crear(payload).subscribe({
      next: respuesta => {
        this.guardando.set(false);
        Swal.fire({
          title: borrador ? 'Borrador guardado' : 'Propuesta registrada',
          text: borrador
            ? 'Puedes completarla más adelante.'
            : 'El Comité ya puede revisarla.',
          icon: 'success',
          confirmButtonText: 'Ver propuesta'
        }).then(() => this.router.navigate(['/propuesta', respuesta.idPropuesta]));
      },
      error: error => {
        this.guardando.set(false);
        Swal.fire({
          title: 'No fue posible guardar',
          text: error?.error?.error?.message ?? 'Intente nuevamente.',
          icon: 'error',
          confirmButtonText: 'Aceptar'
        });
      }
    });
  }

  protected etiquetaPaso(paso: PasoFormulario): string {
    switch (paso) {
      case 1:
        return 'Rama seca';
      case 2:
        return 'Cuánto pesa';
      case 3:
        return 'A quién afecta';
      default:
        return 'Tu idea';
    }
  }

  protected readonly pasos: PasoFormulario[] = [1, 2, 3, 4];
}
