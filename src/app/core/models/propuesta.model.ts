export type EstadoPropuesta =
  | 'nueva'
  | 'revisada'
  | 'en_progreso'
  | 'ejecutada'
  | 'cerrada';

export interface Propuesta {
  idPropuesta: number;
  idDocumentoCreador?: string;
  nombreCreador?: string | null;
  actividadProceso: string;
  tipoSituacion?: string | null;
  tipoSituacionLabel?: string | null;
  quePasa: string;
  frecuencia?: string | null;
  frecuenciaLabel?: string | null;
  veces?: number | null;
  minutosPorVez?: number | null;
  eventosAlMes?: number | null;
  personas?: number | null;
  factorMensual?: number | null;
  horasMesTotal: number;
  horasAnoTotal: number;
  control?: string | null;
  controlLabel?: string | null;
  otrasAreasInvolucradas?: string | null;
  caminoSugerido?: string | null;
  caminoSugeridoLabel?: string | null;
  caminoDecidido?: string | null;
  caminoDecididoLabel?: string | null;
  proceso?: string | null;
  procesoLabel?: string | null;
  tipoProceso?: string | null;
  tipoProcesoLabel?: string | null;
  criticidad?: string | null;
  criticidadLabel?: string | null;
  puntajeCriticidad?: number | null;
  grupoDuplicado?: string | null;
  grupoDuplicadoLabel?: string | null;
  ideaMejora?: string | null;
  analisisInformacion?: string | null;
  /** Documento del miembro de la brigada responsable (SuperIdentity). */
  responsableDocumento?: string | null;
  /** Nombre legible del responsable. */
  responsable?: string | null;
  estadoPropuesta: EstadoPropuesta;
  estadoPropuestaLabel?: string | null;
  olaId?: number | null;
  olaNombre?: string | null;
  olaEstado?: string | null;
  olaEstadoLabel?: string | null;
  olaFechaInicio?: string | null;
  olaFechaFin?: string | null;
  requiereAprobacion: boolean;
  datosIncompletos: boolean;
  fechaCreacion: string;
  fechaModificacion?: string | null;
  herramientas: string[];
  herramientasLabel?: string[];
  afectaciones: string[];
  afectacionesLabel?: string[];
  categorias: string[];
  categoriasLabel?: string[];
}

/** Respuesta del endpoint de equipo: el autor nunca se expone. */
export interface PropuestaJefe extends Omit<Propuesta, 'idDocumentoCreador' | 'nombreCreador'> {
  autor: string;
}

export interface EventoPropuesta {
  idEvento: number;
  tipoEvento: string;
  tipoEventoLabel?: string | null;
  descripcion?: string | null;
  estadoResultante?: string | null;
  estadoResultanteLabel?: string | null;
  actor?: string | null;
  fecha: string;
}

export interface DecisionJefe {
  idDecision: number;
  decision: string;
  decisionLabel?: string | null;
  justificacion: string;
  fechaDecision: string;
  /** Nombre del jefe que decidió (visible para el autor y el Comité). */
  nombreJefe?: string | null;
}

export interface DetallePropuesta {
  propuesta: Propuesta;
  lineaTiempo: EventoPropuesta[];
  decisiones: DecisionJefe[];
}

export interface RespuestaPaginada<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CrearPropuestaPayload {
  actividadProceso: string;
  tipoSituacionId?: number | null;
  quePasa: string;
  frecuenciaId?: number | null;
  veces?: number | null;
  minutosPorVez?: number | null;
  eventosAlMes?: number | null;
  personas?: number | null;
  controlId?: number | null;
  otrasAreasInvolucradas?: string | null;
  caminoSugeridoId?: number | null;
  ideaMejora?: string | null;
  herramientaIds: number[];
  afectacionIds: number[];
  borrador: boolean;
}

export interface EditarPropuestaPayload {
  actividadProceso?: string;
  quePasa?: string;
  veces?: number | null;
  minutosPorVez?: number | null;
  eventosAlMes?: number | null;
  personas?: number | null;
  ideaMejora?: string;
  otrasAreasInvolucradas?: string;
  controlId?: number | null;
  herramientaIds?: number[];
  afectacionIds?: number[];
  borrador?: boolean;
}

/** Filtros combinables del backlog (US-CM-01). */
export interface FiltroPropuestas {
  /** Filtra por identificador de ola. */
  olaId?: number | null;
  /** Filtra por varias olas a la vez (filtro de catálogo múltiple). */
  olaIds?: number[] | null;
  alcance?: 'mio' | 'equipo' | 'backlog';
  /** Filtra por varios estados a la vez (filtro de catálogo múltiple). */
  estado?: string[] | null;
  busqueda?: string | null;
  caminoDecidido?: string[] | null;
  caminoSugerido?: string[] | null;
  criticidad?: string | null;
  proceso?: string[] | null;
  area?: string | null;
  subarea?: string | null;
  /** Filtra por varios grupos de duplicados a la vez (filtro de catálogo múltiple). */
  grupoDuplicadoIds?: number[] | null;
  /** Filtra por varios responsables (documentos) a la vez (filtro de catálogo múltiple). */
  responsables?: string[] | null;
  /** Deja solo las propuestas cuyo responsable es el usuario en sesión. */
  soloMiResponsable?: boolean | null;
  requiereAprobacion?: boolean | null;
  horasMesMin?: number | null;
  horasMesMax?: number | null;
  desde?: string | null;
  hasta?: string | null;
  /** Columna por la que se ordena la tabla. */
  orden?:
    | 'fecha'
    | 'horas'
    | 'criticidad'
    | 'actividad'
    | 'autor'
    | 'estado'
    | 'caminosugerido'
    | 'caminodecidido'
    | 'proceso'
    | 'ola'
    | 'responsable'
    | 'grupoduplicado';
  /** Dirección del orden: asc, desc o vacío (orden natural). */
  direccion?: 'asc' | 'desc' | null;
  page?: number;
  pageSize?: number;
}

/** Payload del panel de clasificación del Comité (US-CM-02). */
export interface ClasificarPropuestaPayload {
  procesoId?: number | null;
  tipoProceso?: string | null;
  caminoDecididoId?: number | null;
  criticidadId?: number | null;
  grupoDuplicadoId?: number | null;
  macroproyectoId?: number | null;
  proyectoOrganizacionalId?: number | null;
  /** Documento del miembro de la brigada responsable. */
  responsableDocumento?: string | null;
  analisisInformacion?: string | null;
}

export interface CambiarEstadoPayload {
  estado: EstadoPropuesta;
  motivo?: string | null;
}

export interface DecisionJefePayload {
  decision: 'aprobada' | 'rechazada';
  justificacion: string;
}

/** Acción en bloque sobre varias propuestas del backlog. */
export interface AccionMasivaPayload {
  idsPropuesta: number[];
  accion: 'estado' | 'asignar' | 'clasificar';
  estado?: string | null;
  /** Documento del miembro de la brigada que se asigna como responsable. */
  responsableDocumento?: string | null;
  /** Clasificación que se aplica a todas las propuestas seleccionadas. */
  clasificacion?: ClasificarPropuestaPayload | null;
  motivo?: string | null;
}

export interface ResultadoAccionMasiva {
  idPropuesta: number;
  exitosa: boolean;
  mensaje?: string | null;
}

/** Resumen estadístico del alcance (tarjetas del backlog y la analítica). */
export interface ResumenPropuestas {
  total: number;
  porEstado: Record<string, number>;
  /** Etiqueta legible de cada estado (clave: código, valor: etiqueta). */
  etiquetasEstado?: Record<string, string>;
  horasMesTotal: number;
  horasAnoTotal: number;
  requierenAprobacion: number;
  sinClasificar: number;
  conProceso: number;
  conDuplicado: number;
  conMacroproyecto: number;
  porcentajeMacroproyecto: number;
}

/** Grupo de duplicados con sus horas reportadas vs. sin duplicar (R-DUP). */
export interface GrupoDuplicadoResumen {
  idGrupoDuplicado: number;
  nombre: string;
  descripcion?: string | null;
  cantidadPropuestas: number;
  horasMesReportadas: number;
  horasMesSinDuplicar: number;
  horasAnoReportadas: number;
  idsPropuesta: number[];
}

/** Solicitud de aprobación pendiente dirigida al jefe (US-JE-01). */
export interface SolicitudAprobacionPendiente {
  idSolicitud: number;
  idPropuesta: number;
  comentario?: string | null;
  fechaSolicitud: string;
  propuesta: PropuestaJefe;
}


/** Grupo de duplicados (CRUD del Comité). */
export interface GrupoDuplicado {
  idGrupoDuplicado: number;
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  cantidadPropuestas: number;
  fechaCreacion?: string;
}

export interface GrupoDuplicadoPayload {
  codigo?: string | null;
  nombre: string;
  descripcion?: string | null;
}
