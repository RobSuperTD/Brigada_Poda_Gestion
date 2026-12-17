import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import {
  DecisionLiderPayload,
  PersonaActiva,
  PropuestaGestion,
  Proyecto,
  RechazoAsignacionPayload
} from '../../../core/models/gestion.model';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { TablaGestionService } from '../../../core/services/tabla-gestion.service';
import { CampoAgrupacionGestion } from '../../../core/utils/agrupacion-gestion.util';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { ColumnaTablaComponent, OpcionFiltro } from '../../../shared/components/columna-tabla/columna-tabla.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { ModalDecisionLiderComponent } from '../../../shared/components/modal-decision-lider/modal-decision-lider.component';
import { TarjetaEstadisticaComponent } from '../../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';
import { TablaGestionBase } from '../tabla-gestion.base';

/**
 * «Gestionar decisiones» (tanda 3 §2.9): las propuestas donde el usuario es líder, guardado o derivado por jerarquía.
 * Son anónimas: sin autor, responsable ni impacto, y la decisión de la brigada no se ve hasta la final. Mismo patrón
 * de tabla que el backlog: tarjetas de estadísticas, búsqueda y agrupación en la cabecera, filtros y orden en
 * cada encabezado y acciones fijas a la derecha.
 */
@Component({
  selector: 'app-gestionar-decisiones',
  providers: [TablaGestionService],
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    BadgeEstadoComponent,
    BadgeValorComponent,
    ColumnaTablaComponent,
    EstadoVacioComponent,
    LoaderComponent,
    ModalDecisionLiderComponent,
    TarjetaEstadisticaComponent
  ],
  templateUrl: './gestionar-decisiones.component.html',
  styles: [
    `
      td a { color: var(--primary-700); text-decoration: none; }
      td a:hover { text-decoration: underline; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GestionarDecisionesComponent extends TablaGestionBase implements OnInit {
  private readonly proyectosApi = inject(ProyectoService);
  private readonly personas = inject(PersonaService);

  protected readonly alcance = 'lider' as const;
  protected readonly camposAgrupacion: CampoAgrupacionGestion[] = ['estado', 'decisionusuario', 'decisionlider', 'decisionfinal'];

  protected readonly proyectos = signal<Proyecto[]>([]);
  /** Lista de líderes (R-LID-04): la necesita el modal para elegir el nuevo líder al rechazar la asignación. */
  protected readonly lideres = signal<PersonaActiva[]>([]);
  protected readonly opcionesProyecto = computed<OpcionFiltro[]>(() =>
    this.proyectos().map(p => ({ valor: p.id, label: p.nombre, clave: 'proyecto' }))
  );

  protected readonly indicadores = computed(() => {
    const r = this.resumen();
    return [
      { titulo: 'Mis propuestas', valor: r?.total ?? this.total(), icono: 'bi-clipboard-data', variante: 'primary' as const },
      { titulo: 'Pendientes de mi decisión', valor: r?.pendientesDeLider ?? 0, icono: 'bi-hourglass-split', variante: 'warning' as const },
      { titulo: 'Con decisión final', valor: r?.conDecisionFinal ?? 0, icono: 'bi-check2-circle', variante: 'success' as const },
      { titulo: 'En seguimiento', valor: r?.porEstado?.['en_seguimiento'] ?? 0, icono: 'bi-calendar-check', variante: 'info' as const },
      { titulo: 'Cerradas', valor: r?.porEstado?.['cerrada'] ?? 0, icono: 'bi-archive', variante: 'secondary' as const },
      { titulo: 'Horas/mes', valor: r?.horasMesTotal ?? 0, icono: 'bi-clock-history', variante: 'info' as const }
    ];
  });

  ngOnInit(): void {
    this.proyectosApi.listar().subscribe({ next: r => this.proyectos.set(r.items), error: () => this.proyectos.set([]) });
    this.personas.lideres().subscribe({ next: r => this.lideres.set(r.items), error: () => this.lideres.set([]) });
    this.cargar();
  }

  /** La propuesta de la fila que se está decidiendo (se muestra en el modal del líder). */
  protected readonly modalDecision = signal<PropuestaGestion | null>(null);
  protected readonly guardandoDecision = signal(false);

  /** Abre el modal de decisión del líder para la fila (justificación, estimación y rechazo). */
  protected decidir(fila: PropuestaGestion): void {
    this.paneles.cerrar();
    this.modalDecision.set(fila);
  }

  protected cerrarDecision(): void {
    this.modalDecision.set(null);
  }

  /** Registra la decisión del líder con su justificación y su estimación de coste laboral. */
  protected registrarDecision(datos: DecisionLiderPayload): void {
    const fila = this.modalDecision();
    if (!fila) return;

    this.guardandoDecision.set(true);
    this.gestion.decisionLider(fila.id, datos).subscribe({
      next: () => {
        this.guardandoDecision.set(false);
        this.modalDecision.set(null);
        this.cargar();
      },
      error: err => {
        this.guardandoDecision.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo registrar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  /** Rechaza la asignación: la propuesta sale de la lista de este líder. */
  protected rechazarAsignacion(datos: RechazoAsignacionPayload): void {
    const fila = this.modalDecision();
    if (!fila) return;

    this.guardandoDecision.set(true);
    this.gestion.rechazarAsignacion(fila.id, datos).subscribe({
      next: () => {
        this.guardandoDecision.set(false);
        this.modalDecision.set(null);
        this.cargar();
        void Swal.fire({ icon: 'success', title: 'Asignación rechazada', text: 'La propuesta vuelve a la brigada.' });
      },
      error: err => {
        this.guardandoDecision.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo rechazar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  /** El líder puede registrar o cambiar su decisión mientras no haya decisión final. */
  protected override puedeDecidir(fila: PropuestaGestion): boolean {
    return !fila.decisionFinal && fila.estado !== 'cerrada' && fila.estado !== 'en_seguimiento';
  }
}
