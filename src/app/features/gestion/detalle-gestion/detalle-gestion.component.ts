import { DatePipe, DecimalPipe, Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';

import {
  DecisionLiderPayload,
  EstimacionCosteLaboral,
  EventoGestion,
  MiembroBrigada,
  PersonaActiva,
  PropuestaDetalleGestion,
  Proyecto,
  RechazoAsignacionPayload,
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
  impactoValido,
  textoEstimacionCoste,
  totalHorasCoste
} from '../../../core/utils/gestion.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { ModalConfirmacionComponent } from '../../../shared/components/modal-confirmacion/modal-confirmacion.component';
import { ModalDecisionLiderComponent } from '../../../shared/components/modal-decision-lider/modal-decision-lider.component';
import {
  ModalSeguimientoComponent,
  ResolucionSeguimiento
} from '../../../shared/components/modal-seguimiento/modal-seguimiento.component';
import { SelectorPersonaComponent } from '../../../shared/components/selector-persona/selector-persona.component';
import { SelectorProyectoComponent } from '../../../shared/components/selector-proyecto/selector-proyecto.component';

/** Una acción que espera la confirmación de la persona antes de ejecutarse. */
interface ConfirmacionPendiente {
  titulo: string;
  mensaje: string;
  textoConfirmar: string;
  icono?: string;
  peligro?: boolean;
  /** Consecuencias que se enumeran bajo la pregunta. */
  lineas?: string[];
  /** El modal muestra el campo de fecha y hora del seguimiento («Pasar a seguimiento»). */
  conFechaSeguimiento?: boolean;
  ejecutar: () => void;
  /** Qué hacer si la persona se arrepiente (p. ej. devolver el selector a su valor). */
  alCancelar?: () => void;
}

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
    ModalConfirmacionComponent,
    ModalDecisionLiderComponent,
    ModalSeguimientoComponent,
    SelectorPersonaComponent,
    SelectorProyectoComponent
  ],
  templateUrl: './detalle-gestion.component.html',
  styles: [
    `
      .dato dt { font-size: 0.75rem; color: var(--text-muted); font-weight: 500; }
      .dato dd { margin-bottom: 0.6rem; }
      .encabezado { background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: var(--radius-lg); padding: 1rem 1.25rem; }
      .encabezado .id { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--text-muted); }
      .encabezado .actividad { font-size: 1.55rem; line-height: 1.25; font-weight: 700; color: var(--text-primary); margin: 0.15rem 0 0; overflow-wrap: anywhere; }
      .encabezado { border-left-width: 6px; }
      .borde-nueva { border-left-color: var(--primary-600); }
      .borde-en_revision { border-left-color: var(--gray-500); }
      .borde-en_proceso { border-left-color: var(--warning-color, #b26a00); }
      .borde-en_seguimiento { border-left-color: var(--info-dark, #13315c); }
      .borde-cerrada { border-left-color: var(--danger-color); }
      .estado-panel { min-width: 14rem; }
      .icono-estado { background: none !important; border: 0 !important; }
      .linea { list-style: none; padding-left: 0; margin: 0; }
      .linea li { border-left: 2px solid var(--border-color); padding: 0 0 0.9rem 0.9rem; position: relative; }
      .linea li::before { content: ''; position: absolute; left: -6px; top: 4px; width: 10px; height: 10px; border-radius: 50%; background: var(--primary-400); }
      .linea li.sistema::before { background: var(--gray-400); }
      .linea li.slack-fallida::before { background: var(--danger-color); }
      .chip-eventos { background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 999px; color: var(--text-primary); font-size: 0.75rem; padding: 0.15rem 0.6rem; }
      .chip-eventos:hover { border-color: var(--primary-500); }
      .chip-eventos.chip-alerta { background: var(--warning-color, #b26a00); border-color: var(--warning-color, #b26a00); color: #fff; }
      .aviso-rechazo { border-left: 4px solid var(--warning-color, #b26a00); }
      .tarjeta-impacto { background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: var(--radius-lg); padding: 0.75rem 0.9rem; }
      .tarjeta-impacto .titulo { font-size: 0.85rem; font-weight: 600; color: var(--text-primary); }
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
  /** Lista de líderes (R-LID-04): se carga completa una vez y el selector la filtra en el navegador. */
  protected readonly lideres = signal<PersonaActiva[]>([]);
  protected readonly errorLideres = signal<string | null>(null);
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
    return this.esLider() && !!d && !d.decisionFinal && d.estado !== 'cerrada' && d.estado !== 'en_seguimiento';
  });
  protected readonly bloqueadaPorFinal = computed(() => {
    const d = this.detalle();
    return !!d && (!!d.decisionFinal || d.estado === 'cerrada' || d.estado === 'en_seguimiento');
  });
  protected readonly puedeConfirmar = computed(() => {
    const d = this.detalle();
    return this.esBrigada() && !!d?.confirmacionPendiente && d.documentoDecisorBrigada !== this.perfilService.perfil()?.documento;
  });
  /**
   * El bloque «Impacto y cierre» solo existe en «En seguimiento» y solo para la brigada (R-IMP-01).
   */
  protected readonly puedeCerrar = computed(() => {
    const d = this.detalle();
    return this.esBrigada() && !!d && d.estado === 'en_seguimiento' && !!d.decisionFinal;
  });
  /**
   * «Pasar a seguimiento»: solo la brigada, y solo desde «En proceso» con decisión final y sin confirmación
   * pendiente (§5.2 y §8.1).
   */
  protected readonly puedePasarASeguimiento = computed(() => {
    const d = this.detalle();
    return this.esBrigada() && !!d && d.estado === 'en_proceso' && !!d.decisionFinal && !d.confirmacionPendiente;
  });

  // ---------------------------------------------------------------- contador de eventos (§8.1)

  /** Eventos de la línea de tiempo que ve el usuario (sin lecturas, avisos de Slack ni comentarios). */
  protected readonly cantidadEventos = computed(() => this.detalle()?.cantidadEventos ?? 0);

  /** Desde cuántos eventos el contador avisa de un posible reproceso (20 por defecto). */
  protected readonly umbralEventos = computed(() => this.detalle()?.umbralEventosAlerta ?? 20);

  /** El contador está en alerta: el texto «Posible reproceso» acompaña al chip (no solo el color). */
  protected readonly alertaReproceso = computed(() => this.cantidadEventos() >= this.umbralEventos());

  /** «1 evento» o «N eventos». */
  protected readonly textoEventos = computed(() =>
    this.cantidadEventos() === 1 ? '1 evento' : `${this.cantidadEventos()} eventos`
  );

  // ---------------------------------------------------------------- aviso «Asignación rechazada» (R-DEC-14)

  /**
   * Aviso «Asignación rechazada»: solo la brigada y mientras la propuesta conserve la marca. Desaparece solo cuando
   * el backend deja de mandarlo (al asignar un líder).
   */
  protected readonly avisoRechazo = computed(() => {
    const d = this.detalle();
    if (!this.esBrigada() || !d?.asignacionRechazada) return null;
    return d.asignacionRechazadaDetalle ?? null;
  });

  /** La acción que espera confirmación (se muestra en un modal). */
  protected readonly pendiente = signal<ConfirmacionPendiente | null>(null);

  /** El modal de decisión del líder (justificación, estimación y rechazo de la asignación). */
  protected readonly modalDecisionLider = signal(false);

  /** El seguimiento que se está marcando como realizado o cancelado (se muestra en un modal). */
  protected readonly seguimientoModal = signal<{ seguimiento: Seguimiento; modo: 'realizado' | 'cancelado' | null } | null>(null);

  // Formularios
  protected decisionBrigada = '';
  protected confirmacion = '';
  protected personasImpacto: number | null = null;
  protected horasImpacto: number | null = null;
  protected comentario = '';
  protected segTitulo = '';
  protected segFecha = '';
  protected segDescripcion = '';
  /** La casilla «Involucrar al líder» viene marcada por defecto (R-SEG-08). */
  protected segIncluyeLider = true;

  /** Fecha y hora del seguimiento que se va a crear, en hora local del navegador (`datetime-local`). */
  protected readonly fechaSeguimiento = signal('');

  /** El seguimiento que se está editando (reprogramar fecha y hora o cambiar la casilla del líder). */
  protected readonly editandoSeguimiento = signal<number | null>(null);
  protected segEditaFecha = '';
  protected segEditaIncluyeLider = false;

  ngOnInit(): void {
    if (!this.id) {
      this.error.set('La propuesta solicitada no es válida.');
      this.cargando.set(false);
      return;
    }

    const arrancar = () => {
      this.cargarLideres();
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

    // El formulario de impacto se precarga con la estimación del líder (R-IMP-05), si la hay; no se pisa lo que la
    // brigada ya escribió.
    if (this.personasImpacto === null && this.horasImpacto === null) {
      const pre = detalle.estimacionLider ?? detalle.impacto ?? null;
      this.personasImpacto = pre?.personas ?? null;
      this.horasImpacto = pre?.horasMes ?? null;
    }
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

  /** La lista de líderes se carga una sola vez por pantalla (R-LID-04). La necesita también el líder, para el rechazo. */
  private cargarLideres(): void {
    this.personas.lideres().subscribe({
      next: r => {
        this.lideres.set(r.items);
        this.errorLideres.set(null);
      },
      error: err => {
        this.lideres.set([]);
        this.errorLideres.set(extraerErrorApi(err).mensaje);
      }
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
    const camino = this.decisionBrigada;
    if (!camino) return;

    const lineas = ['Queda en la línea de tiempo y se avisa por Slack a las personas involucradas.'];
    lineas.push(
      camino === 'aclarar_procedimiento'
        ? 'Otro miembro de la brigada deberá confirmar la decisión final.'
        : 'Si coincide con la decisión del líder, será la decisión final y las decisiones quedarán bloqueadas.'
    );
    this.pedir({
      titulo: 'Registrar la decisión de la brigada',
      mensaje: `¿Registrar «${etiquetaCamino(camino)}» como decisión de la brigada sobre la propuesta #${this.id}?`,
      textoConfirmar: 'Registrar',
      lineas,
      ejecutar: () => this.ejecutar('decisionBrigada', this.gestion.decisionBrigada(this.id, camino), () => (this.decisionBrigada = ''))
    });
  }

  // ---------------------------------------------------------------- decisión del líder

  /** Abre el modal de decisión del líder (justificación, estimación y rechazo de la asignación). */
  protected abrirModalDecisionLider(): void {
    this.modalDecisionLider.set(true);
  }

  /** Registra la decisión del líder con su justificación y su estimación de coste laboral. */
  protected registrarDecisionLider(datos: DecisionLiderPayload): void {
    this.accion.set('decisionLider');
    this.guardando.set(true);
    this.gestion.decisionLider(this.id, datos).subscribe({
      next: detalle => {
        this.aplicar(detalle);
        this.guardando.set(false);
        this.modalDecisionLider.set(false);
        this.cargarEventos();
      },
      error: err => {
        this.guardando.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo registrar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  /**
   * Rechaza la asignación: la propuesta deja de ser del líder, así que no se recarga el detalle y se vuelve a la
   * lista de «Gestionar decisiones».
   */
  protected rechazarAsignacion(datos: RechazoAsignacionPayload): void {
    this.accion.set('rechazarAsignacion');
    this.guardando.set(true);
    this.gestion.rechazarAsignacion(this.id, datos).subscribe({
      next: () => {
        this.guardando.set(false);
        this.modalDecisionLider.set(false);
        void Swal.fire({
          icon: 'success',
          title: 'Asignación rechazada',
          text: 'La propuesta vuelve a la brigada.'
        }).then(() => void this.router.navigateByUrl('/gestionar-decisiones'));
      },
      error: err => {
        this.guardando.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo rechazar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  protected confirmar(): void {
    const camino = this.confirmacion;
    if (!camino) return;

    this.pedir({
      titulo: 'Confirmar la decisión final',
      mensaje: `¿Confirmar «${etiquetaCamino(camino)}» como decisión final de la propuesta #${this.id}?`,
      textoConfirmar: 'Confirmar',
      lineas: [
        camino === 'simplificar'
          ? 'La propuesta pasa a estar en proceso: luego la brigada podrá pasararla a seguimiento.'
          : 'La propuesta pasa a seguimiento y se crea el seguimiento automático.',
        'La decisión final no se puede cambiar después.'
      ],
      ejecutar: () => this.ejecutar('confirmar', this.gestion.confirmar(this.id, camino), () => (this.confirmacion = ''))
    });
  }

  // ---------------------------------------------------------------- pasar a seguimiento

  /**
   * Abre el modal de «Pasar a seguimiento». La fecha y la hora vienen de la propuesta (`fechaSeguimientoSugerida`,
   * en ISO UTC) y se muestran en hora local del navegador; se pueden cambiar antes de confirmar.
   */
  protected abrirModalPasarSeguimiento(): void {
    const sugerida = this.detalle()?.fechaSeguimientoSugerida;
    this.fechaSeguimiento.set(sugerida ? this.aLocal(sugerida) : this.fechaPorDefecto());

    this.pedir({
      titulo: 'Pasar a seguimiento',
      mensaje: `¿Pasar la propuesta #${this.id} a seguimiento?`,
      textoConfirmar: 'Pasar a seguimiento',
      icono: 'bi-arrow-repeat',
      conFechaSeguimiento: true,
      lineas: ['La propuesta pasa a «En seguimiento» y se avisa por Slack al líder y al responsable.'],
      ejecutar: () => this.pasarASeguimiento()
    });
  }

  /** Envía el cambio de estado con la fecha y la hora confirmadas (en ISO UTC). */
  private pasarASeguimiento(): void {
    const fecha = new Date(this.fechaSeguimiento());
    this.ejecutar(
      'pasarSeguimiento',
      this.gestion.pasarSeguimiento(this.id, Number.isNaN(fecha.getTime()) ? undefined : fecha.toISOString()),
      () => this.cargarSeguimientos()
    );
  }

  /** La fecha del modal tiene que estar puesta y ser futura (§5.3). */
  protected fechaSeguimientoValida(): boolean {
    if (!this.fechaSeguimiento()) return false;
    const fecha = new Date(this.fechaSeguimiento());
    return !Number.isNaN(fecha.getTime()) && fecha.getTime() > Date.now();
  }

  /** Si el modal espera una fecha, no se puede confirmar sin una fecha válida. */
  protected puedeConfirmarPendiente(): boolean {
    const c = this.pendiente();
    if (!c) return false;
    return c.conFechaSeguimiento ? this.fechaSeguimientoValida() : true;
  }

  /** Un instante ISO UTC, en el formato de `datetime-local` (hora local del navegador). */
  private aLocal(iso: string): string {
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return '';

    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    const horas = String(fecha.getHours()).padStart(2, '0');
    const minutos = String(fecha.getMinutes()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}T${horas}:${minutos}`;
  }

  /** Si el backend no propone una fecha, se sugiere la de la regla: 30 días por delante, a las 09:00. */
  private fechaPorDefecto(): string {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + 30);
    fecha.setHours(9, 0, 0, 0);
    return this.aLocal(fecha.toISOString());
  }

  // ---------------------------------------------------------------- impacto y cierre

  /**
   * Personas entero > 0 y horas al mes por persona > 0. El impacto se exige **siempre** (R-IMP-02), también con la
   * decisión final «mantener».
   */
  protected impactoValido(): boolean {
    return impactoValido(this.personasImpacto, this.horasImpacto);
  }

  /** El total de horas al mes: personas × horas al mes por persona (R-IMP-05). */
  protected totalImpacto(): number | null {
    return totalHorasCoste({ personas: this.personasImpacto ?? null, horasMes: this.horasImpacto ?? null });
  }

  /** Por qué todavía no se puede cerrar (o `null` si se puede). */
  protected motivoSinCierre(): string | null {
    const d = this.detalle();
    if (!d) return null;
    if (d.estado === 'cerrada') return 'La propuesta ya está cerrada.';
    if (d.confirmacionPendiente) return 'Falta que otro miembro de la brigada confirme la decisión final.';
    if (d.estado === 'en_proceso') return d.decisionFinal ? 'Primero pasa la propuesta a seguimiento.' : 'Falta la decisión final.';
    if (d.estado !== 'en_seguimiento') return 'Se podrá cerrar cuando la propuesta pase a seguimiento.';
    if (!d.decisionFinal) return 'Falta la decisión final.';
    if (!this.impactoValido()) return 'Para cerrar hacen falta las personas afectadas y las horas al mes por persona.';
    return null;
  }

  /** Los seguimientos que están programados: al cerrar se cancelan (R-SEG-11). */
  protected seguimientosProgramados(): Seguimiento[] {
    return this.seguimientos().filter(s => s.estado === 'programado');
  }

  /**
   * Cierra la propuesta en un solo paso (R-IMP-01): registra el impacto y cancela los seguimientos pendientes. El
   * modal avisa de los seguimientos que se van a cancelar (R-IMP-04).
   */
  protected cerrar(): void {
    if (this.motivoSinCierre()) return;

    const personas = this.personasImpacto ?? 0;
    const horas = this.horasImpacto ?? 0;
    const total = this.totalImpacto() ?? 0;
    const pendientes = this.seguimientosProgramados();

    const lineas = ['Al cerrar la propuesta se registra el impacto y los seguimientos pendientes se cancelan.'];
    if (pendientes.length > 0) {
      lineas.push(`Se cancelarán ${pendientes.length} seguimientos programados al cerrar:`);
      for (const s of pendientes) lineas.push(`«${s.titulo}» · ${this.fechaLegible(s.fechaProgramada)}`);
    }
    lineas.push(`Impacto: ${personas} persona(s) afectadas × ${horas} h/mes por persona = ${total} h/mes en total.`);
    lineas.push('Se avisa por Slack al autor, al líder y al responsable.');
    lineas.push('Una propuesta cerrada no se puede reabrir.');

    this.pedir({
      titulo: 'Cerrar la propuesta',
      mensaje: `¿Cerrar la propuesta #${this.id}?`,
      textoConfirmar: 'Cerrar propuesta',
      peligro: true,
      icono: 'bi-exclamation-triangle',
      lineas,
      ejecutar: () => this.ejecutar('cerrar', this.gestion.cerrar(this.id, { personas, horasMes: horas }))
    });
  }

  /** Una fecha legible: «dd/mm/aaaa hh:mm» (hora local del navegador). */
  private fechaLegible(iso: string): string {
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return iso;

    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(fecha.getDate())}/${p(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${p(fecha.getHours())}:${p(fecha.getMinutes())}`;
  }

  // ---------------------------------------------------------------- líder, responsable, proyecto

  protected cambiarLider(persona: PersonaActiva, selector: SelectorPersonaComponent): void {
    const actual = this.detalle()?.lider?.nombre;
    if (persona.nombre === actual) {
      selector.restablecer();
      return;
    }

    const lineas = ['Se descarta la decisión del líder anterior.'];
    if (!persona.tieneCorreo) lineas.push('Esa persona no tiene correo registrado: no recibirá avisos de Slack.');
    this.pedir({
      titulo: 'Cambiar el líder',
      mensaje: `¿Asignar a ${persona.nombre} como líder de la propuesta #${this.id}?`,
      textoConfirmar: 'Asignar',
      lineas,
      ejecutar: () => this.ejecutar('lider', this.gestion.lider(this.id, persona.documento)),
      alCancelar: () => selector.restablecer()
    });
  }

  /** Asigna (si aún no hay) o reasigna el responsable; solo la brigada lo hace y nunca se asigna solo. */
  protected elegirResponsable(persona: PersonaActiva, selector: SelectorPersonaComponent): void {
    const reasignacion = !!this.detalle()?.responsable;
    if (persona.documento === this.detalle()?.responsable?.documento) {
      selector.restablecer();
      return;
    }

    this.pedir({
      titulo: reasignacion ? 'Reasignar el responsable' : 'Asignar el responsable',
      mensaje: `¿${reasignacion ? 'Reasignar' : 'Asignar'} a ${persona.nombre} como responsable de la propuesta #${this.id}?`,
      textoConfirmar: reasignacion ? 'Reasignar' : 'Asignar',
      lineas: ['Se le avisa por Slack.'],
      ejecutar: () => this.ejecutar('responsable', this.gestion.responsable(this.id, persona.documento)),
      alCancelar: () => selector.restablecer()
    });
  }

  protected elegirProyecto(proyecto: Proyecto | null, selector: SelectorProyectoComponent): void {
    const actual = this.detalle()?.proyecto?.id ?? null;
    const nuevo = proyecto?.id ?? null;
    if (nuevo === actual) {
      selector.restablecer();
      return;
    }

    const lineas = [actual !== null && nuevo !== null ? 'Reemplaza al proyecto actual: una propuesta tiene un solo proyecto.' : 'Queda registrado en la línea de tiempo.'];
    if (proyecto?.nombreLider && proyecto.tipo !== 'brigada') {
      lineas.push(`${proyecto.nombreLider} pasa a ser el líder de la propuesta.`);
    }

    this.pedir({
      titulo: proyecto ? 'Asociar el proyecto' : 'Quitar el proyecto',
      mensaje: proyecto
        ? `¿Asociar el proyecto «${proyecto.nombre}» a la propuesta #${this.id}?`
        : `¿Quitar el proyecto «${this.detalle()?.proyecto?.nombre}» de la propuesta #${this.id}?`,
      textoConfirmar: proyecto ? 'Asociar' : 'Quitar',
      lineas,
      ejecutar: () => this.ejecutar('proyecto', this.gestion.proyecto(this.id, nuevo)),
      alCancelar: () => selector.restablecer()
    });
  }

  // ---------------------------------------------------------------- confirmación

  private pedir(confirmacion: ConfirmacionPendiente): void {
    this.pendiente.set(confirmacion);
  }

  protected aceptarPendiente(): void {
    const c = this.pendiente();
    this.pendiente.set(null);
    c?.ejecutar();
  }

  protected rechazarPendiente(): void {
    const c = this.pendiente();
    this.pendiente.set(null);
    c?.alCancelar?.();
  }

  // ---------------------------------------------------------------- comentarios y seguimientos

  protected comentar(): void {
    if (!this.comentario.trim()) return;
    this.ejecutar('comentar', this.gestion.comentar(this.id, this.comentario.trim()), () => (this.comentario = ''));
  }

  /**
   * Programa un seguimiento de la propuesta. El responsable es el de la propuesta (no se elige) y el líder se
   * involucra con la casilla (R-SEG-08).
   */
  protected programarSeguimiento(): void {
    if (!this.segTitulo.trim() || !this.segFecha) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Indique el título y la fecha del seguimiento.' });
      return;
    }

    const fecha = new Date(this.segFecha);
    if (Number.isNaN(fecha.getTime())) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Indique una fecha y hora válidas.' });
      return;
    }

    this.accion.set('seguimiento');
    this.guardando.set(true);
    this.seguimientosApi
      .crear({
        idPropuesta: this.id,
        titulo: this.segTitulo.trim(),
        descripcion: this.segDescripcion.trim() || null,
        fechaProgramada: fecha.toISOString(),
        incluyeLider: this.segIncluyeLider
      })
      .subscribe({
        next: () => {
          this.segTitulo = this.segFecha = this.segDescripcion = '';
          this.segIncluyeLider = true;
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

  /** Abre la edición de un seguimiento programado: se puede cambiar la fecha y la hora y la casilla del líder. */
  protected editarSeguimiento(seguimiento: Seguimiento): void {
    this.editandoSeguimiento.set(seguimiento.id);
    this.segEditaFecha = this.aLocal(seguimiento.fechaProgramada);
    this.segEditaIncluyeLider = seguimiento.incluyeLider;
  }

  protected cancelarEdicionSeguimiento(): void {
    this.editandoSeguimiento.set(null);
  }

  /** Guarda los cambios del seguimiento (reprogramación y casilla del líder). */
  protected guardarSeguimiento(seguimiento: Seguimiento): void {
    const fecha = new Date(this.segEditaFecha);
    if (!this.segEditaFecha || Number.isNaN(fecha.getTime())) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Indique una fecha y hora válidas.' });
      return;
    }

    this.accion.set('seguimiento-' + seguimiento.id);
    this.guardando.set(true);
    this.seguimientosApi
      .actualizar(seguimiento.id, {
        idPropuesta: this.id,
        titulo: seguimiento.titulo,
        descripcion: seguimiento.descripcion ?? null,
        fechaProgramada: fecha.toISOString(),
        incluyeLider: this.segEditaIncluyeLider
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.editandoSeguimiento.set(null);
          this.cargarSeguimientos();
          this.cargarEventos();
        },
        error: err => {
          this.guardando.set(false);
          void Swal.fire({ icon: 'error', title: 'No se pudo actualizar', text: extraerErrorApi(err).mensaje });
        }
      });
  }

  protected cerrarSeguimiento(seguimiento: Seguimiento, estado: 'realizado' | 'cancelado'): void {
    this.seguimientoModal.set({ seguimiento, modo: estado });
  }

  /** Abre el detalle de un seguimiento (sin acciones): lo usa el líder, que solo lee. */
  protected verSeguimiento(seguimiento: Seguimiento): void {
    this.seguimientoModal.set({ seguimiento, modo: null });
  }

  protected resolverSeguimiento(seguimiento: Seguimiento, resolucion: ResolucionSeguimiento): void {
    this.accion.set('seguimiento-' + seguimiento.id);
    this.guardando.set(true);
    this.seguimientosApi.cambiarEstado(seguimiento.id, resolucion.estado, resolucion.resultado ?? undefined).subscribe({
      next: () => {
        this.guardando.set(false);
        this.seguimientoModal.set(null);
        this.cargarSeguimientos();
        this.cargarEventos();
      },
      error: err => {
        this.guardando.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo actualizar', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  // ---------------------------------------------------------------- presentación

  /** Icono y frase corta que explican el estado de la propuesta de un vistazo. */
  protected infoEstado(d: PropuestaDetalleGestion): { icono: string; ayuda: string } {
    if (d.confirmacionPendiente) return { icono: 'bi-hourglass-split', ayuda: 'Esperando que otro miembro de la brigada confirme' };
    switch (d.estado) {
      case 'nueva': return { icono: 'bi-inbox', ayuda: 'Todavía no tiene decisiones registradas' };
      case 'en_revision': return { icono: 'bi-search', ayuda: 'Faltan decisiones o no coinciden' };
      case 'en_proceso': return { icono: 'bi-gear', ayuda: 'Hay decisión final: se está ejecutando' };
      case 'en_seguimiento': return { icono: 'bi-calendar-check', ayuda: 'En seguimiento: se revisa el resultado a los 30 días' };
      case 'cerrada': return { icono: 'bi-check2-circle', ayuda: 'La propuesta ya fue cerrada' };
      default: return { icono: 'bi-circle', ayuda: '' };
    }
  }

  protected etiquetaSeguimiento(estado: string): string {
    return estado === 'programado' ? 'Programado' : estado === 'realizado' ? 'Realizado' : 'Cancelado';
  }

  /** La estimación de coste laboral del líder, como se muestra: «N personas × H h/mes por persona = T h/mes en total». */
  protected textoEstimacion(estimacion?: EstimacionCosteLaboral | null): string {
    return textoEstimacionCoste(estimacion);
  }

  // ---------------------------------------------------------------- bloque «Impacto» (§8.1)

  /** Personas del formulario (las anotó el autor). */
  protected personasAutor(): number | null {
    return this.detalle()?.personas ?? null;
  }

  /**
   * Horas al mes **por persona** del autor: el total del formulario (que ya suma a todas las personas) repartido
   * entre ellas (R-CALC).
   */
  protected horasMesPorPersonaAutor(): number | null {
    const d = this.detalle();
    if (!d || !d.personas || d.personas <= 0) return null;
    return d.horasMes / d.personas;
  }

  /** El total de las personas: las horas al mes del formulario. */
  protected totalPersonasAutor(): number | null {
    return this.detalle()?.horasMes ?? null;
  }

  /** Las horas al año del autor. */
  protected horasAnoAutor(): number | null {
    return this.detalle()?.horasAno ?? null;
  }

  /** Un número para mostrar (dos decimales, sin ceros de sobra) o «—» si no hay valor. */
  protected numero(valor?: number | null): string {
    if (valor === null || valor === undefined) return '—';
    return String(Math.round(valor * 100) / 100);
  }

  // ---------------------------------------------------------------- desplazamientos dentro de la página

  /** Baja a un punto de la misma página (la línea de tiempo, los controles de líder y proyecto). */
  protected irA(id: string): void {
    const elemento = document.getElementById(id);
    if (!elemento) return;

    elemento.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /** El chip de eventos baja a la línea de tiempo. */
  protected irALineaTiempo(): void {
    this.irA('linea-tiempo');
  }

  /** El aviso «Asignación rechazada» lleva al control del líder. */
  protected irAlLider(): void {
    this.irA('control-lider');
  }

  /** El aviso «Asignación rechazada» lleva al control del proyecto. */
  protected irAlProyecto(): void {
    this.irA('control-proyecto');
  }

  protected etiquetasDe(lista: { etiqueta: string }[] | undefined): string {
    return (lista ?? []).map(o => o.etiqueta).join(', ') || '—';
  }

  protected claseEvento(evento: EventoGestion): string {
    if (evento.tipo === 'notificacion_slack' && evento.datos?.['estado'] === 'fallida') return 'slack-fallida';
    return evento.origen === 'sistema' ? 'sistema' : '';
  }
}
