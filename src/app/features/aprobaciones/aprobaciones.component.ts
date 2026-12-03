import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';

import { CatalogoItem } from '../../core/models/catalogo.model';
import {
  PropuestaJefe,
  SolicitudAprobacionPendiente
} from '../../core/models/propuesta.model';
import { CatalogoService } from '../../core/services/catalogo.service';
import { PropuestaService } from '../../core/services/propuesta.service';
import { extraerErrorApi } from '../../core/utils/error-api.util';
import { BadgeEstadoComponent } from '../../shared/components/badge-estado/badge-estado.component';
import { OlaChipComponent } from '../../shared/components/ola-chip/ola-chip.component';
import { EstadoVacioComponent } from '../../shared/components/estado-vacio/estado-vacio.component';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

/**
 * Aprobaciones del jefe inmediato (ÉPICA E): backlog **anónimo** de su equipo, con la decisión
 * (aprobar / rechazar) y justificación obligatoria.
 */
@Component({
  selector: 'app-aprobaciones',
  imports: [
    FormsModule,
    DecimalPipe,
    BadgeEstadoComponent,
    OlaChipComponent,
    EstadoVacioComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './aprobaciones.component.html',
  styleUrl: './aprobaciones.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AprobacionesComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);
  private readonly catalogoService = inject(CatalogoService);

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);

  /** Propuestas del equipo (anonimizadas). */
  readonly equipo = signal<PropuestaJefe[]>([]);
  /** Solicitudes de aprobación abiertas dirigidas a este jefe. */
  readonly pendientes = signal<SolicitudAprobacionPendiente[]>([]);

  readonly filtroEstado = signal<string>('');
  readonly filtroCriticidad = signal<string>('');
  readonly busqueda = signal<string>('');
  /** Agrupa las filas de la tabla por ola. */
  readonly agruparPorOla = signal(false);

  readonly criticidades = signal<CatalogoItem[]>([]);
  readonly estados = [
    { valor: 'nueva', texto: 'Nueva' },
    { valor: 'revisada', texto: 'Revisada' },
    { valor: 'en_progreso', texto: 'En progreso' },
    { valor: 'ejecutada', texto: 'Ejecutada' },
    { valor: 'cerrada', texto: 'Cerrada' }
  ];

  /** Propuesta seleccionada para decidir. */
  readonly enDecision = signal<PropuestaJefe | null>(null);
  readonly justificacion = signal('');
  readonly errorDecision = signal<string | null>(null);
  readonly decidiendo = signal(false);

  /** Filas agrupadas por ola (cuando el usuario activa la agrupación). */
  readonly gruposPorOla = computed(() => {
    const items = this.equipo();

    if (!this.agruparPorOla()) {
      return [];
    }

    const mapa = new Map<number | null, { id: number | null; nombre: string; propuestas: PropuestaJefe[] }>();

    for (const propuesta of items) {
      const clave = propuesta.olaId ?? null;
      const existente = mapa.get(clave);

      if (existente) {
        existente.propuestas.push(propuesta);
      } else {
        mapa.set(clave, {
          id: clave,
          nombre: propuesta.olaNombre ?? 'Sin ola asignada',
          propuestas: [propuesta]
        });
      }
    }

    return Array.from(mapa.values());
  });

  readonly indicadores = computed(() => {
    const equipo = this.equipo();
    const pendientes = this.pendientes();

    return [
      {
        titulo: 'Equipo',
        valor: equipo.length,
        icono: 'bi-people',
        variante: 'primary' as const
      },
      {
        titulo: 'Por aprobar',
        valor: pendientes.length,
        icono: 'bi-hourglass-split',
        variante: 'warning' as const
      },
      {
        titulo: 'Horas/mes',
        valor: equipo.reduce((total, p) => total + (p.horasMesTotal ?? 0), 0),
        icono: 'bi-clock-history',
        variante: 'info' as const
      },
      {
        titulo: 'En progreso',
        valor: equipo.filter(p => p.estadoPropuesta === 'en_progreso').length,
        icono: 'bi-arrow-repeat',
        variante: 'secondary' as const
      },
      {
        titulo: 'Ejecutadas',
        valor: equipo.filter(p => p.estadoPropuesta === 'ejecutada').length,
        icono: 'bi-check2-circle',
        variante: 'success' as const
      }
    ];
  });

  /** Solicitudes pendientes: la fuente de verdad para el botón de decidir. */
  protected pendienteDe(idPropuesta: number): SolicitudAprobacionPendiente | undefined {
    return this.pendientes().find(item => item.idPropuesta === idPropuesta);
  }

  ngOnInit(): void {
    this.cargar();
    this.catalogoService.listar('criticidad').subscribe(items => this.criticidades.set(items));
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);

    this.propuestaService.listarEquipo({
      alcance: 'equipo',
      estado: this.filtroEstado() || null,
      criticidad: this.filtroCriticidad() || null,
      busqueda: this.busqueda() || null,
      page: 1,
      pageSize: 100
    }).subscribe({
      next: respuesta => {
        this.equipo.set(respuesta.items);
        this.cargando.set(false);
      },
      error: error => {
        this.error.set(extraerErrorApi(error).mensaje);
        this.cargando.set(false);
      }
    });

    this.propuestaService.aprobacionesPendientes().subscribe({
      next: pendientes => this.pendientes.set(pendientes),
      error: () => this.pendientes.set([])
    });
  }

  protected aplicarFiltros(): void {
    this.cargar();
  }

  // ---------------------------------------------------------------- Decisión

  protected abrirDecision(propuesta: PropuestaJefe): void {
    this.enDecision.set(propuesta);
    this.justificacion.set('');
    this.errorDecision.set(null);
  }

  protected cerrarDecision(): void {
    this.enDecision.set(null);
    this.justificacion.set('');
    this.errorDecision.set(null);
  }

  protected async decidir(propuesta: PropuestaJefe, decision: 'aprobada' | 'rechazada'): Promise<void> {
    const justificacion = this.justificacion().trim();

    if (justificacion.length < 10) {
      this.errorDecision.set('La justificación es obligatoria y debe tener al menos 10 caracteres.');
      return;
    }

    const confirmacion = await Swal.fire({
      title: decision === 'aprobada' ? '¿Aprobar la propuesta?' : '¿Rechazar la propuesta?',
      text: decision === 'aprobada'
        ? 'La propuesta queda respaldada por su jefe inmediato.'
        : 'La propuesta se rechaza y el autor verá el motivo.',
      icon: decision === 'aprobada' ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonText: decision === 'aprobada' ? 'Aprobar' : 'Rechazar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });

    if (!confirmacion.isConfirmed) {
      return;
    }

    this.decidiendo.set(true);
    this.errorDecision.set(null);

    this.propuestaService.decidir(propuesta.idPropuesta, { decision, justificacion }).subscribe({
      next: () => {
        this.decidiendo.set(false);
        this.cerrarDecision();
        this.cargar();
        this.notificar('exito', decision === 'aprobada' ? 'Propuesta aprobada' : 'Propuesta rechazada');
      },
      error: error => {
        this.decidiendo.set(false);
        this.errorDecision.set(extraerErrorApi(error).mensaje);
      }
    });
  }

  protected async notificar(icono: 'exito' | 'error', texto: string): Promise<void> {
    await Swal.fire({
      icon: icono === 'exito' ? 'success' : 'error',
      title: texto,
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2500
    });
  }
}
