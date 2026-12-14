import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import { FiltroGestion, PropuestaGestion } from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { CAMINOS_DECISION, OPCIONES_CAMINO, OPCIONES_ESTADO, etiquetaCamino, etiquetaEstado } from '../../../core/utils/gestion.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { FiltroMultipleComponent } from '../../../shared/components/filtro-multiple/filtro-multiple.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';

/**
 * «Mis decisiones» (tanda 3 §2.9): las propuestas donde el usuario es líder, guardado o derivado por jerarquía.
 * Son anónimas: sin autor, responsable ni impacto, y la decisión de la brigada no se ve hasta la final.
 */
@Component({
  selector: 'app-mis-decisiones',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
    BadgeEstadoComponent,
    BadgeValorComponent,
    EstadoVacioComponent,
    FiltroMultipleComponent,
    LoaderComponent
  ],
  templateUrl: './mis-decisiones.component.html',
  styles: [
    `
      .tabla-gestion th { white-space: nowrap; font-size: 0.78rem; }
      .tabla-gestion td { font-size: 0.85rem; vertical-align: middle; }
      .col-actividad { min-width: 16rem; max-width: 26rem; }
      th.ordenable { cursor: pointer; user-select: none; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MisDecisionesComponent implements OnInit {
  private readonly gestion = inject(GestionService);
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<PropuestaGestion[]>([]);
  protected readonly total = signal(0);
  protected readonly filtro = signal<FiltroGestion>({
    alcance: 'lider',
    page: 1,
    pageSize: 25,
    orden: 'fecha',
    direccion: 'desc'
  });

  protected readonly opcionesEstado = OPCIONES_ESTADO;
  protected readonly opcionesCamino = OPCIONES_CAMINO;
  protected readonly caminos = CAMINOS_DECISION;
  protected readonly etiquetaCamino = etiquetaCamino;
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.total() / (this.filtro().pageSize ?? 25))));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.temporizador && clearTimeout(this.temporizador));
  }

  ngOnInit(): void {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.gestion.listar(this.filtro()).subscribe({
      next: r => {
        this.items.set(r.items);
        this.total.set(r.total);
        this.cargando.set(false);
      },
      error: err => {
        this.error.set(extraerErrorApi(err).mensaje);
        this.cargando.set(false);
      }
    });
  }

  protected cambiar(parcial: Partial<FiltroGestion>): void {
    this.filtro.update(f => ({ ...f, ...parcial, page: parcial.page ?? 1 }));
    this.cargar();
  }

  protected buscar(texto: string): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.cambiar({ busqueda: texto.trim() || undefined }), 350);
  }

  protected ordenarPor(columna: string): void {
    const f = this.filtro();
    this.cambiar({ orden: columna, direccion: f.orden === columna && f.direccion === 'asc' ? 'desc' : 'asc' });
  }

  protected iconoOrden(columna: string): string {
    const f = this.filtro();
    if (f.orden !== columna) return 'bi-arrow-down-up text-muted';
    return f.direccion === 'asc' ? 'bi-sort-up' : 'bi-sort-down';
  }

  protected irA(pagina: number): void {
    this.filtro.update(f => ({ ...f, page: Math.min(Math.max(1, pagina), this.paginas()) }));
    this.cargar();
  }

  /** Mientras no haya decisión final el líder puede registrar o cambiar la suya. */
  protected puedeDecidir(fila: PropuestaGestion): boolean {
    return !fila.decisionFinal && fila.estado !== 'cerrada';
  }

  protected decidir(fila: PropuestaGestion, camino: string): void {
    if (!camino) return;
    void Swal.fire({
      icon: 'question',
      title: 'Registrar mi decisión',
      text: `¿Registrar «${etiquetaCamino(camino)}» como su decisión sobre la propuesta ${fila.id}?`,
      showCancelButton: true,
      confirmButtonText: 'Registrar',
      cancelButtonText: 'Cancelar'
    }).then(resultado => {
      if (!resultado.isConfirmed) {
        this.cargar();
        return;
      }

      this.gestion.decisionLider(fila.id, camino).subscribe({
        next: () => this.cargar(),
        error: err => {
          this.cargar();
          void Swal.fire({ icon: 'error', title: 'No se pudo registrar', text: extraerErrorApi(err).mensaje });
        }
      });
    });
  }
}
