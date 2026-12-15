import { DatePipe, DecimalPipe, Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';

import {
  EventoGestion,
  MiembroBrigada,
  PersonaActiva,
  PropuestaDetalleGestion,
  Proyecto,
  Seguimiento
} from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { PerfilService } from '../../../core/services/perfil.service';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { SeguimientoService } from '../../../core/services/seguimiento.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import {
  CAMINOS_CONFIRMACION,
  CAMINOS_DECISION,
  etiquetaCamino,
  etiquetaEstado,
  exigeImpacto
} from '../../../core/utils/gestion.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { SelectorPersonaComponent } from '../../../shared/components/selector-persona/selector-persona.component';

/**
 * Detalle de una propuesta del flujo nuevo (tanda 3 §2.9): contenido del formulario (solo lectura), decisiones,
 * impacto y cierre, líder, responsable, proyecto, seguimientos y línea de tiempo. El líder ve la versión
 * anónima: sin autor, responsable ni impacto, y sin la decisión de la brigada hasta que sea final.
 */
@Component({
  selector: 'app-detalle-gestion',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    BadgeEstadoComponent,
    BadgeValorComponent,
    LoaderComponent,
    SelectorPersonaComponent
  ],
  templateUrl: './detalle-gestion.component.html',
  styles: [
    `
      .dato dt { font-size: 0.75rem; color: var(--text-muted); font-weight: 500; }
      .dato dd { margin-bottom: 0.6rem; }
      .linea { list-style: none; padding-left: 0; margin: 0; }
      .linea li { border-left: 2px solid var(--border-color); padding: 0 0 0.9rem 0.9rem; position: relative; }
      .linea li::before { content: ''; position: absolute; left: -6px; top: 4px; width: 10px; height: 10px; border-radius: 50%; background: var(--primary-400); }
      .linea li.sistema::before { background: var(--gray-400); }
      .linea li.slack-fallida::before { background: var(--danger-color); }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DetalleGestionComponent implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly gestion = inject(GestionService);
  private readonly proyectosApi = inject(ProyectoService);
  private readonly seguimientosApi = inject(SeguimientoService);
  private readonly personas = inject(PersonaService);
  private readonly perfilService = inject(PerfilService);

  protected readonly id = Number(this.ruta.snapshot.paramMap.get('id'));

  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);

  /** Cuál acción está en curso (para mostrar el loader en su botón y no en los demás). */
  protected readonly accion = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly detalle = signal<PropuestaDetalleGestion | null>(null);
  protected readonly eventos = signal<EventoGestion[]>([]);
  protected readonly seguimientos = signal<Seguimiento[]>([]);
  protected readonly miembros = signal<MiembroBrigada[]>([]);
  protected readonly proyectos = signal<Proyecto[]>([]);

  protected readonly etiquetaCamino = etiquetaCamino;
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly caminos = CAMINOS_DECISION;
  protected readonly confirmaciones = CAMINOS_CONFIRMACION;

  /** Brigada y administrador: permiso 923. */
  protected readonly esBrigada = computed(() => this.perfilService.esBrigada());

  private readonly location = inject(Location);
  private readonly router = inject(Router);

  /** Destino de «Volver» cuando no hay una página anterior de la aplicación (se abrió el enlace directo, p. ej. desde Slack). */
  private readonly rutaPorDefecto = computed(() => (this.esBrigada() ? '/backlog' : '/gestionar-decisiones'));

  /** `href` real del enlace (respeta el `baseHref`), para abrirlo en otra pestaña con clic derecho. */
  protected readonly hrefVolver = computed(() => this.location.prepareExternalUrl(this.rutaPorDefecto()));

  /**
   * Vuelve a la página desde la que se llegó (backlog, gestionar decisiones, calendario…), con sus filtros. Si no hay
   * una anterior dentro de la aplicación, va a la lista que le corresponde al rol.
   */
  protected volver(evento: Event): void {
    const mouse = evento as MouseEvent;
    if (mouse.ctrlKey || mouse.metaKey || mouse.shiftKey || mouse.button === 1) return;   // abrir en otra pestaña

    evento.preventDefault();
    const idNavegacion = (history.state as { navigationId?: number } | null)?.navigationId ?? 1;
    if (idNavegacion > 1) this.location.back();
    else void this.router.navigateByUrl(this.rutaPorDefecto(), { replaceUrl: true });
  }
  /** El usuario es el líder de esta propuesta (guardado o derivado). */
  protected readonly esLider = computed(() => {
    const documento = this.perfilService.perfil()?.documento;
    return !!documento && this.detalle()?.lider?.documento === documento;
  });
  protected readonly puedeDecidirComoLider = computed(() => {
    const d = this.detalle();
    return this.esLider() && !!d && !d.decisionFinal && d.estado !== 'cerrada';
  });
  protected readonly bloqueadaPorFinal = computed(() => {
    const d = this.detalle();
    return !!d && (!!d.decisionFinal || d.estado === 'cerrada');
  });
  protected readonly puedeConfirmar = computed(() => {
    const d = this.detalle();
    return this.esBrigada() && !!d?.confirmacionPendiente && d.documentoDecisorBrigada !== this.perfilService.perfil()?.documento;
  });
  protected readonly requiereImpacto = computed(() => {
    const d = this.detalle();
    return !!d && d.estado === 'en_proceso' && exigeImpacto(d.decisionFinal);
  });
  /** Proyecto elegido en el selector (el de la propuesta, hasta que se cambie). */
  protected readonly proyectoElegido = signal<number | null>(null);
  /** Hay un cambio sin guardar en el proyecto elegido. */
  protected readonly proyectoCambio = computed(() => (this.detalle()?.proyecto?.id ?? null) !== this.proyectoElegido());

  // Formularios
  protected decisionBrigada = '';
  protected decisionLider = '';
  protected confirmacion = '';
  protected personasImpacto: number | null = null;
  protected horasImpacto: number | null = null;
  protected comentario = '';
  protected segTitulo = '';
  protected segFecha = '';
  protected segDescripcion = '';
  protected segResponsable = '';

  /** El selector del responsable del seguimiento, para volver a «Yo» tras programar. */
  private readonly selectorSeguimiento = viewChild<SelectorPersonaComponent>('selectorSeguimiento');

  ngOnInit(): void {
    if (!this.id) {
      this.error.set('La propuesta solicitada no es válida.');
      this.cargando.set(false);
      return;
    }

    const arrancar = () => {
      if (this.esBrigada()) {
        this.personas.miembrosBrigada().subscribe({ next: r => this.miembros.set(r.items), error: () => this.miembros.set([]) });
        this.proyectosApi.listar().subscribe({ next: r => this.proyectos.set(r.items), error: () => this.proyectos.set([]) });
      }

      this.recargar();
    };

    if (this.perfilService.perfil()) arrancar();
    else this.perfilService.cargar().subscribe({ next: arrancar, error: arrancar });
  }

  // ---------------------------------------------------------------- carga

  private recargar(): void {
    this.gestion.obtener(this.id).subscribe({
      next: detalle => {
        this.aplicar(detalle);
        this.cargando.set(false);
        this.cargarEventos();
        this.cargarSeguimientos();
      },
      error: err => {
        this.error.set(err?.status === 404 ? 'La propuesta no existe o no está disponible para usted.' : extraerErrorApi(err).mensaje);
        this.cargando.set(false);
      }
    });
  }

  private aplicar(detalle: PropuestaDetalleGestion): void {
    this.detalle.set(detalle);
    this.proyectoElegido.set(detalle.proyecto?.id ?? null);
    this.personasImpacto = detalle.impacto?.personas ?? null;
    this.horasImpacto = detalle.impacto?.horasMes ?? null;
  }

  private cargarEventos(): void {
    this.gestion.eventos(this.id).subscribe({
      next: r => this.eventos.set([...r.items].reverse()),
      error: () => this.eventos.set([])
    });
  }

  private cargarSeguimientos(): void {
    this.seguimientosApi.listar({ propuesta: this.id }).subscribe({
      next: r => this.seguimientos.set(r.items),
      error: () => this.seguimientos.set([])
    });
  }

  /** Ejecuta una operación y refresca la vista con el detalle que devuelve el backend. */
  private ejecutar(accion: string, operacion: Observable<PropuestaDetalleGestion>, alTerminar?: () => void): void {
    this.accion.set(accion);
    this.guardando.set(true);
    operacion.subscribe({
      next: detalle => {
        this.aplicar(detalle);
        this.guardando.set(false);
        alTerminar?.();
        this.cargarEventos();
      },
      error: err => {
        this.guardando.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo completar', text: extraerErrorApi(err).mensaje });
        this.recargar();
      }
    });
  }

  // ---------------------------------------------------------------- decisiones

  protected registrarDecisionBrigada(): void {
    if (!this.decisionBrigada) return;
    this.ejecutar('decisionBrigada', this.gestion.decisionBrigada(this.id, this.decisionBrigada), () => (this.decisionBrigada = ''));
  }

  protected registrarDecisionLider(): void {
    if (!this.decisionLider) return;
    this.ejecutar('decisionLider', this.gestion.decisionLider(this.id, this.decisionLider), () => (this.decisionLider = ''));
  }

  protected confirmar(): void {
    if (!this.confirmacion) return;
    this.ejecutar('confirmar', this.gestion.confirmar(this.id, this.confirmacion), () => (this.confirmacion = ''));
  }

  // ---------------------------------------------------------------- impacto y cierre

  protected guardarImpacto(): void {
    if (!this.personasImpacto || !this.horasImpacto) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Indique la cantidad de personas afectadas y las horas al mes liberadas.' });
      return;
    }

    this.ejecutar('impacto', this.gestion.impacto(this.id, this.personasImpacto, this.horasImpacto));
  }

  protected cerrar(): void {
    void Swal.fire({
      icon: 'question',
      title: 'Cerrar la propuesta',
      text: 'Se avisará al autor, al líder y al responsable. ¿Desea cerrarla?',
      showCancelButton: true,
      confirmButtonText: 'Cerrar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (r.isConfirmed) this.ejecutar('cerrar', this.gestion.cerrar(this.id));
    });
  }

  // ---------------------------------------------------------------- líder, responsable, proyecto

  protected cambiarLider(persona: PersonaActiva): void {
    const aviso = persona.tieneCorreo ? '' : ' Esa persona no tiene correo registrado: no recibirá avisos de Slack.';
    void Swal.fire({
      icon: 'question',
      title: 'Cambiar el líder',
      text: `¿Asignar a ${persona.nombre} como líder? Se descarta la decisión del líder anterior.${aviso}`,
      showCancelButton: true,
      confirmButtonText: 'Asignar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (r.isConfirmed) this.ejecutar('lider', this.gestion.lider(this.id, persona.documento));
    });
  }

  /** Asigna (si aún no hay) o reasigna el responsable; solo la brigada lo hace y nunca se asigna solo. */
  protected elegirResponsable(persona: PersonaActiva, selector: SelectorPersonaComponent): void {
    const reasignacion = !!this.detalle()?.responsable;
    void Swal.fire({
      icon: 'question',
      title: reasignacion ? 'Reasignar el responsable' : 'Asignar el responsable',
      text: `¿${reasignacion ? 'Reasignar' : 'Asignar'} a ${persona.nombre} como responsable de la propuesta? Se le avisará por Slack.`,
      showCancelButton: true,
      confirmButtonText: reasignacion ? 'Reasignar' : 'Asignar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      selector.limpiar();
      if (r.isConfirmed) this.ejecutar('responsable', this.gestion.responsable(this.id, persona.documento));
    });
  }

  protected guardarProyecto(): void {
    this.ejecutar('proyecto', this.gestion.proyecto(this.id, this.proyectoElegido()));
  }

  // ---------------------------------------------------------------- comentarios y seguimientos

  protected comentar(): void {
    if (!this.comentario.trim()) return;
    this.ejecutar('comentar', this.gestion.comentar(this.id, this.comentario.trim()), () => (this.comentario = ''));
  }

  protected programarSeguimiento(): void {
    if (!this.segTitulo.trim() || !this.segFecha) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Indique el título y la fecha del seguimiento.' });
      return;
    }

    this.accion.set('seguimiento');
    this.guardando.set(true);
    this.seguimientosApi
      .crear({
        idPropuesta: this.id,
        titulo: this.segTitulo.trim(),
        descripcion: this.segDescripcion.trim() || null,
        fechaProgramada: new Date(this.segFecha).toISOString(),
        documentoResponsable: this.segResponsable || null
      })
      .subscribe({
        next: () => {
          this.segTitulo = this.segFecha = this.segDescripcion = this.segResponsable = '';
          this.selectorSeguimiento()?.limpiar();
          this.guardando.set(false);
          this.cargarSeguimientos();
          this.cargarEventos();
        },
        error: err => {
          this.guardando.set(false);
          void Swal.fire({ icon: 'error', title: 'No se pudo programar', text: extraerErrorApi(err).mensaje });
        }
      });
  }

  protected cerrarSeguimiento(seguimiento: Seguimiento, estado: 'realizado' | 'cancelado'): void {
    const preguntar = estado === 'realizado'
      ? Swal.fire({ title: 'Seguimiento realizado', input: 'textarea', inputLabel: 'Nota de resultado (opcional)', showCancelButton: true, confirmButtonText: 'Marcar realizado', cancelButtonText: 'Cancelar' })
      : Swal.fire({ icon: 'question', title: 'Cancelar el seguimiento', text: '¿Desea cancelarlo?', showCancelButton: true, confirmButtonText: 'Cancelar seguimiento', cancelButtonText: 'Volver' });

    void preguntar.then(r => {
      if (!r.isConfirmed) return;
      this.accion.set('seguimiento-' + seguimiento.id);
      this.guardando.set(true);
      this.seguimientosApi.cambiarEstado(seguimiento.id, estado, typeof r.value === 'string' ? r.value : undefined).subscribe({
        next: () => {
          this.guardando.set(false);
          this.cargarSeguimientos();
          this.cargarEventos();
        },
        error: err => {
          this.guardando.set(false);
          void Swal.fire({ icon: 'error', title: 'No se pudo actualizar', text: extraerErrorApi(err).mensaje });
        }
      });
    });
  }

  // ---------------------------------------------------------------- presentación

  protected etiquetaSeguimiento(estado: string): string {
    return estado === 'programado' ? 'Programado' : estado === 'realizado' ? 'Realizado' : 'Cancelado';
  }

  protected etiquetasDe(lista: { etiqueta: string }[] | undefined): string {
    return (lista ?? []).map(o => o.etiqueta).join(', ') || '—';
  }

  protected claseEvento(evento: EventoGestion): string {
    if (evento.tipo === 'notificacion_slack' && evento.datos?.['estado'] === 'fallida') return 'slack-fallida';
    return evento.origen === 'sistema' ? 'sistema' : '';
  }
}
