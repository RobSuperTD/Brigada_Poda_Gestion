import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';

import { CatalogoItem } from '../../../core/models/catalogo.model';
import { CrearPropuestaPayload } from '../../../core/models/propuesta.model';
import { CatalogoService } from '../../../core/services/catalogo.service';
import { PropuestaService } from '../../../core/services/propuesta.service';

type PasoFormulario = 1 | 2 | 3 | 4;

@Component({
  selector: 'app-nueva-propuesta',
  imports: [ReactiveFormsModule, DecimalPipe],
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
    tipoSituacionId: [null, [Validators.required]],
    quePasa: ['', [Validators.required, Validators.maxLength(4000)]],
    frecuenciaId: [null, [Validators.required]],
    veces: [1, [Validators.required, Validators.min(0.0001)]],
    minutosPorVez: [null, [Validators.required, Validators.min(0.0001)]],
    eventosAlMes: [null],
    personas: [1, [Validators.required, Validators.min(1)]],
    afectacionIds: [[], [Validators.required]],
    otrasAreasInvolucradas: [''],
    herramientaIds: [[]],
    controlId: [null],
    caminoSugeridoId: [null],
    ideaMejora: ['', [Validators.maxLength(400)]]
  });

  /** Caminos sugeridos (excluye los decididos por el Comite). */
  readonly caminosSugeridos = computed(() => this.caminos().filter(c => c.tipo === 'sugerido'));

  /** Factor mensual calculado en vivo (misma regla del backend: R-CALC). */
  readonly factorMensual = computed(() => {
    const frecuencia = this.frecuencias().find(
      f => f.id === this.formulario.controls['frecuenciaId'].value
    )?.valor;

    switch (frecuencia) {
      case 'diaria':
        return 22;
      case 'semanal':
        return 4.33;
      case 'por_eventos':
        return Number(this.formulario.controls['eventosAlMes'].value ?? 1);
      default:
        return 1;
    }
  });

  readonly horasMes = computed(() => {
    const minutos = Number(this.formulario.controls['minutosPorVez'].value ?? 0);
    const veces = Number(this.formulario.controls['veces'].value ?? 0);
    const personas = Number(this.formulario.controls['personas'].value ?? 0);
    if (!minutos || !veces || !personas) return 0;
    return ((minutos * veces * this.factorMensual()) / 60) * personas;
  });

  readonly horasAnio = computed(() => this.horasMes() * 12);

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

  protected esFrecuenciaEventos(): boolean {
    const frecuencia = this.frecuencias().find(
      f => f.id === this.formulario.controls['frecuenciaId'].value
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
        return this.formulario.controls['afectacionIds'].valid;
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
      tipoSituacionId: valor.tipoSituacionId ?? null,
      quePasa: valor.quePasa,
      frecuenciaId: valor.frecuenciaId ?? null,
      veces: valor.veces ?? null,
      minutosPorVez: valor.minutosPorVez ?? null,
      eventosAlMes: valor.eventosAlMes ?? null,
      personas: valor.personas ?? null,
      controlId: valor.controlId ?? null,
      otrasAreasInvolucradas: valor.otrasAreasInvolucradas || null,
      caminoSugeridoId: valor.caminoSugeridoId ?? null,
      ideaMejora: valor.ideaMejora || null,
      herramientaIds: valor.herramientaIds ?? [],
      afectacionIds: valor.afectacionIds ?? [],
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
