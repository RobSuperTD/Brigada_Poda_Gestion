import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, TemplateRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';

import { PropuestaGestion, Proyecto } from '../../../core/models/gestion.model';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { TablaGestionService } from '../../../core/services/tabla-gestion.service';
import { CampoAgrupacionGestion } from '../../../core/utils/agrupacion-gestion.util';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { ColumnaTablaComponent, OpcionFiltro } from '../../../shared/components/columna-tabla/columna-tabla.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { ModalConfirmacionComponent } from '../../../shared/components/modal-confirmacion/modal-confirmacion.component';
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
    ModalConfirmacionComponent,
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

  protected readonly alcance = 'lider' as const;
  protected readonly camposAgrupacion: CampoAgrupacionGestion[] = ['estado', 'decisionusuario', 'decisionlider', 'decisionfinal'];
  protected readonly plantillaMenuDecision = viewChild.required<TemplateRef<unknown>>('menuDecision');

  protected readonly proyectos = signal<Proyecto[]>([]);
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
    this.cargar();
  }

  /** La decisión de una fila que espera confirmación (se muestra en un modal). */
  protected readonly decisionPendiente = signal<{ fila: PropuestaGestion; camino: string } | null>(null);

  /** Pide confirmar la decisión del líder (es la decisión de la persona, no de la brigada). */
  protected decidir(fila: PropuestaGestion, camino: string): void {
    this.paneles.cerrar();
    this.decisionPendiente.set({ fila, camino });
  }

  protected cancelarDecision(): void {
    this.decisionPendiente.set(null);
  }

  protected confirmarDecision(): void {
    const pendiente = this.decisionPendiente();
    this.decisionPendiente.set(null);
    if (!pendiente) return;

    this.cargando.set(true);
    this.gestion.decisionLider(pendiente.fila.id, pendiente.camino).subscribe({
      next: () => this.cargar(),
      error: err => {
        this.cargar();
        void Swal.fire({ icon: 'error', title: 'No se pudo registrar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  /** El líder puede registrar o cambiar su decisión mientras no haya decisión final. */
  protected override puedeDecidir(fila: PropuestaGestion): boolean {
    return !fila.decisionFinal && fila.estado !== 'cerrada' && fila.estado !== 'en_seguimiento';
  }
}
