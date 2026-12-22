/** Contratos del flujo nuevo (tanda 3): propuestas leídas de Snowflake y gestionadas por la brigada. */

export interface Funcionalidades {
  formularioPoda: boolean;
  edicionAutor: boolean;
  olas: boolean;
  aprobacionJefe: boolean;
  misPropuestas: boolean;
  derivacionCamino: boolean;
  cambioEstadoManual: boolean;
  caminoDecidido: boolean;
}

export type EstadoGestion = 'nueva' | 'en_revision' | 'en_proceso' | 'en_seguimiento' | 'cerrada';

export type CaminoGestion =
  | 'eliminar'
  | 'simplificar'
  | 'aclarar_procedimiento'
  | 'mantener';

export interface OpcionCatalogo {
  codigo: string | null;
  etiqueta: string;
}

export interface PersonaRef {
  documento?: string | null;
  nombre?: string | null;
  cargo?: string | null;
}

/** De dónde viene el líder de la propuesta: el jefe del autor, un proyecto, la brigada o un rechazo anterior. */
export type OrigenLider = 'jerarquia' | 'proyecto' | 'brigada' | 'rechazo';

export interface LiderGestion extends PersonaRef {
  /** Cómo llegó a ser el líder de la propuesta (R-DEC-13 y R-DEC-14). */
  origen?: OrigenLider | null;
  /** `false` cuando es solo el jefe del autor derivado por jerarquía y aún no está guardado. */
  confirmado: boolean;
}

export interface ProyectoRef {
  id: number;
  nombre: string;
  tipo: string;
}

export interface ImpactoGestion {
  personas?: number | null;
  horasMes?: number | null;
}

/**
 * Aviso «Asignación rechazada» de la brigada (tanda 4, R-DEC-14): quién rechazó, en qué proyecto y por qué. Solo la
 * brigada, y mientras la propuesta conserve la marca.
 */
export interface AsignacionRechazadaDetalle {
  fecha: string;
  lider: PersonaRef;
  proyecto?: string | null;
  justificacion?: string | null;
}

/** Estimación de coste laboral del líder (R-DEC-12): personas afectadas y horas al mes **por persona**. */
export interface EstimacionCosteLaboral {
  personas?: number | null;
  horasMes?: number | null;
}

export interface FuenteGestion {
  actualizadoEnUtc: string;
  desactualizada: boolean;
}

export interface PropuestaGestion {
  /** ID de respuesta (texto): el ID de Forms como texto («13») o un código histórico («EI-114»). */
  id: string;
  fecha?: string | null;
  actividad?: string | null;
  tipoSituacion?: OpcionCatalogo | null;
  frecuencia?: string | null;
  horasMes: number;
  horasAno: number;
  datosIncompletos: boolean;
  /** Solo para la brigada: el líder nunca recibe la identidad del autor. */
  autor?: { documento?: string | null; nombre?: string | null } | null;
  estado: EstadoGestion | string;
  decisionUsuario?: string | null;
  decisionBrigada?: string | null;
  decisionLider?: string | null;
  decisionFinal?: string | null;
  /** Quién registró la última decisión de la brigada (lo mantiene el backend; el frontend no lo usa). */
  documentoDecisorBrigada?: string | null;
  lider?: LiderGestion | null;
  liderNoDisponible: boolean;
  responsable?: PersonaRef | null;
  /** El proyecto de la propuesta: una propuesta tiene a lo sumo uno. */
  proyecto?: ProyectoRef | null;
  impacto?: ImpactoGestion | null;
  /** Estimación de coste laboral que hizo el líder al decidir. La ven la brigada y el líder. */
  estimacionLider?: EstimacionCosteLaboral | null;
  fechaCierre?: string | null;
  /**
   * Solo para la brigada: `true` si el líder de un proyecto devolvió la propuesta y sigue sin líder (R-DEC-14). Es la
   * marca «Asignación rechazada» de las listas.
   */
  asignacionRechazada?: boolean;
}

export interface PropuestaDetalleGestion extends PropuestaGestion {
  quePasa?: string | null;
  /** Justificación que dio el líder al decidir. La ven la brigada y el líder (nunca el autor). */
  justificacionLider?: string | null;
  /**
   * Fecha y hora (ISO UTC) que propone el modal de «Pasar a seguimiento». Solo la brigada, y solo cuando la
   * propuesta está en proceso con decisión final. La hora es editable en el modal.
   */
  fechaSeguimientoSugerida?: string | null;
  /**
   * Solo para la brigada y mientras la propuesta tenga la marca «Asignación rechazada»: quién rechazó, el proyecto
   * y la justificación.
   */
  asignacionRechazadaDetalle?: AsignacionRechazadaDetalle | null;
  /**
   * Eventos de la línea de tiempo que ve el usuario, sin `lectura`, `notificacion_slack` ni `comentario`: un
   * indicador de reproceso (tanda 4 §8.1). El líder cuenta solo los que ve.
   */
  cantidadEventos?: number;
  /** Desde esta cantidad de eventos el contador se pone en alerta («Posible reproceso»). */
  umbralEventosAlerta?: number;
  veces?: number | null;
  eventosAlMes?: number | null;
  minutosPorVez?: number | null;
  personas?: number | null;
  factorMensual?: number | null;
  afectacion: OpcionCatalogo[];
  otrasAreas: OpcionCatalogo[];
  herramientas: OpcionCatalogo[];
  control?: OpcionCatalogo | null;
  ideaMejora?: string | null;
  fuente?: FuenteGestion | null;
}

export interface ListaGestion {
  items: PropuestaGestion[];
  total: number;
  page: number;
  pageSize: number;
  fuente?: FuenteGestion | null;
}

/** Resumen de las tarjetas de estadísticas: mismo corte que el listado (respeta los filtros). */
export interface ResumenGestion {
  total: number;
  /** Siempre las cinco claves: nueva, en_revision, en_proceso, en_seguimiento y cerrada. */
  porEstado: Record<string, number>;
  conDecisionFinal: number;
  /** Sin decisión del líder ni decisión final: lo que le falta decidir al líder. */
  pendientesDeLider: number;
  /** Con la marca «Asignación rechazada»: la brigada debe asignarles un líder o un proyecto. Solo para la brigada. */
  porReasignar?: number;
  conProyecto: number;
  horasMesTotal: number;
  horasAnoTotal: number;
  fuente?: FuenteGestion | null;
}

export interface OpcionesFiltroGestion {
  lideres: { valor: string; etiqueta: string }[];
}

export interface FiltroGestion {
  alcance: 'backlog' | 'lider';
  busqueda?: string;
  estado?: string[];
  decisionUsuario?: string[];
  decisionBrigada?: string[];
  decisionLider?: string[];
  decisionFinal?: string[];
  lider?: string[];
  responsable?: string[];
  proyecto?: number[];
  desde?: string;
  hasta?: string;
  horasMesMin?: number;
  horasMesMax?: number;
  orden?: string;
  direccion?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface EventoGestion {
  id: number;
  tipo: string;
  etiqueta: string;
  fechaEvento: string;
  fechaRegistro: string;
  actor: PersonaRef;
  origen: string;
  descripcion?: string | null;
  estadoAnterior?: string | null;
  estadoResultante?: string | null;
  datos?: Record<string, unknown> | null;
}

export interface ResultadoEnBloque {
  id: number;
  ok: boolean;
  codigo?: string | null;
  mensaje?: string | null;
}

/** Resultado de una acción en bloque sobre propuestas: `id` es el ID de respuesta (texto). */
export interface ResultadoEnBloquePropuesta {
  id: string;
  ok: boolean;
  codigo?: string | null;
  mensaje?: string | null;
}

export interface TipoProyecto {
  id: number;
  codigo: string;
  label: string;
  semilla: boolean;
  activo: boolean;
}

export interface Proyecto {
  id: number;
  nombre: string;
  idTipoProyecto: number;
  tipo: string;
  tipoEtiqueta: string;
  documentoLider?: string | null;
  nombreLider?: string | null;
  activo: boolean;
  propuestas: number;
}

export interface ProyectoPayload {
  nombre: string;
  idTipoProyecto: number;
  documentoLider: string;
}

export interface PersonaActiva {
  documento: string;
  nombre: string;
  cargo?: string | null;
  area?: string | null;
  subarea?: string | null;
  tieneCorreo: boolean;
}

export interface MiembroBrigada {
  documento: string;
  nombre: string;
  cargo?: string | null;
  area?: string | null;
  subarea?: string | null;
}

export type EstadoSeguimiento = 'programado' | 'realizado' | 'cancelado';

export interface Seguimiento {
  id: number;
  /** `proyecto` solo en datos históricos: los seguimientos de proyecto están deshabilitados (R-SEG-07). */
  tipo: 'propuesta' | 'proyecto';
  /** ID de respuesta (texto) de la propuesta. */
  idPropuesta?: string | null;
  /** Solo por datos históricos: los seguimientos nuevos son siempre de una propuesta. */
  idProyecto?: number | null;
  proyecto?: string | null;
  titulo: string;
  descripcion?: string | null;
  fechaProgramada: string;
  estado: EstadoSeguimiento;
  resultado?: string | null;
  /** El responsable es el de la propuesta: puede no haber (la propuesta no tiene responsable). */
  documentoResponsable?: string | null;
  nombreResponsable?: string | null;
  /** Si el seguimiento involucra al líder de la propuesta (R-SEG-08). */
  incluyeLider: boolean;
  /** `automatico` si lo creó el sistema al entrar en «En seguimiento» (§5.3). */
  origen: 'manual' | 'automatico';
}

/**
 * Seguimiento de una propuesta (R-SEG-07 y R-SEG-08): el responsable es el de la propuesta y no se captura; el líder
 * se involucra con una casilla.
 */
export interface SeguimientoPayload {
  /** ID de respuesta (texto) de la propuesta (obligatorio). */
  idPropuesta: string;
  titulo: string;
  descripcion?: string | null;
  fechaProgramada: string;
  /** Si el seguimiento involucra al líder de la propuesta. */
  incluyeLider: boolean;
}

/** Decisión del líder (R-DEC-11 y R-DEC-12): camino, justificación y estimación de coste laboral. */
export interface DecisionLiderPayload {
  camino: CaminoGestion;
  justificacion: string;
  /** Personas afectadas (entero > 0). */
  cantidadPersonas: number;
  /** Horas al mes **por persona** (decimal > 0). */
  horasMes: number;
}

/**
 * Rechazo de la asignación (R-DEC-13 y R-DEC-14): la justificación siempre y el nuevo líder solo cuando el líder no
 * llegó por un proyecto (en ese caso lo decide la brigada).
 */
export interface RechazoAsignacionPayload {
  justificacion: string;
  documentoNuevoLider?: string | null;
}
