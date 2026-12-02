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
  quePasa: string;
  frecuencia?: string | null;
  veces?: number | null;
  minutosPorVez?: number | null;
  eventosAlMes?: number | null;
  personas?: number | null;
  factorMensual?: number | null;
  horasMesTotal: number;
  horasAnoTotal: number;
  control?: string | null;
  otrasAreasInvolucradas?: string | null;
  caminoSugerido?: string | null;
  caminoDecidido?: string | null;
  proceso?: string | null;
  tipoProceso?: string | null;
  criticidad?: string | null;
  puntajeCriticidad?: number | null;
  grupoDuplicado?: string | null;
  ideaMejora?: string | null;
  analisisInformacion?: string | null;
  responsable?: string | null;
  accionATomar?: string | null;
  estadoPropuesta: EstadoPropuesta;
  olaId?: number | null;
  olaNombre?: string | null;
  requiereAprobacion: boolean;
  datosIncompletos: boolean;
  fechaCreacion: string;
  fechaModificacion?: string | null;
  herramientas: string[];
  afectaciones: string[];
  categorias: string[];
}

/** Respuesta del endpoint de equipo: el autor nunca se expone. */
export interface PropuestaJefe extends Omit<Propuesta, 'idDocumentoCreador' | 'nombreCreador'> {
  autor: string;
}

export interface EventoPropuesta {
  idEvento: number;
  tipoEvento: string;
  descripcion?: string | null;
  accionATomar?: string | null;
  estadoResultante?: string | null;
  actor?: string | null;
  fecha: string;
}

export interface DecisionJefe {
  idDecision: number;
  decision: string;
  justificacion: string;
  fechaDecision: string;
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

export interface FiltroPropuestas {
  alcance?: 'mio' | 'equipo' | 'backlog';
  estado?: string | null;
  busqueda?: string | null;
  requiereAprobacion?: boolean | null;
  desde?: string | null;
  hasta?: string | null;
  page?: number;
  pageSize?: number;
}
