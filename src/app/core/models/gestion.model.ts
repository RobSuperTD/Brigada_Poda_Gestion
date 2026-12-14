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

export type EstadoGestion = 'nueva' | 'en_revision' | 'en_proceso' | 'cerrada';

export type CaminoGestion =
  | 'eliminar'
  | 'simplificar'
  | 'automatizar'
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

export interface LiderGestion extends PersonaRef {
  origen?: string | null;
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

export interface FuenteGestion {
  actualizadoEnUtc: string;
  desactualizada: boolean;
}

export interface PropuestaGestion {
  /** ID de respuesta de Forms. */
  id: number;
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
  sinGestionar: boolean;
  decisionUsuario?: string | null;
  decisionBrigada?: string | null;
  decisionLider?: string | null;
  decisionFinal?: string | null;
  confirmacionPendiente: boolean;
  documentoDecisorBrigada?: string | null;
  lider?: LiderGestion | null;
  liderNoDisponible: boolean;
  responsable?: PersonaRef | null;
  proyectos: ProyectoRef[];
  impacto?: ImpactoGestion | null;
  fechaCierre?: string | null;
}

export interface PropuestaDetalleGestion extends PropuestaGestion {
  quePasa?: string | null;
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
  sinGestionar: number;
  /** Siempre las cuatro claves: nueva, en_revision, en_proceso y cerrada. */
  porEstado: Record<string, number>;
  conDecisionFinal: number;
  /** Sin decisión del líder ni decisión final: lo que le falta decidir al líder. */
  pendientesDeLider: number;
  confirmacionPendiente: number;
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
  sinGestionar?: boolean | null;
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
  tipo: 'propuesta' | 'proyecto';
  idPropuesta?: number | null;
  idProyecto?: number | null;
  proyecto?: string | null;
  titulo: string;
  descripcion?: string | null;
  fechaProgramada: string;
  estado: EstadoSeguimiento;
  resultado?: string | null;
  documentoResponsable: string;
  nombreResponsable?: string | null;
}

export interface SeguimientoPayload {
  idPropuesta?: number | null;
  idProyecto?: number | null;
  titulo: string;
  descripcion?: string | null;
  fechaProgramada: string;
  documentoResponsable?: string | null;
}
