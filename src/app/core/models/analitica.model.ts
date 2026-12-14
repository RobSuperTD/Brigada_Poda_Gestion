/** Serie de datos de la analítica (una etiqueta y su valor). */
export interface SerieAnalitica {
  etiqueta: string;
  valor: number;
}

/** Punto de la tendencia temporal. */
export interface PuntoTendencia {
  periodo: string;
  propuestas: number;
  horasMes: number;
}

/** Carga de trabajo por responsable del Comité. */
export interface CargaResponsable {
  responsableDocumento: string;
  responsable: string;
  propuestas: number;
  horasMes: number;
}

/** Analítica consolidada del alcance consultado. */
export interface AnaliticaPropuestas {
  total: number;
  horasMesTotal: number;
  horasAnoTotal: number;
  sinClasificar: number;
  requierenAprobacion: number;
  sinDuplicar: number;
  conDuplicado: number;
  horasMesSinDuplicar: number;
  horasMesAhorro: number;
  promedioHorasPropuesta: number;
  porEstado: SerieAnalitica[];
  porCaminoSugerido: SerieAnalitica[];
  porCaminoDecidido: SerieAnalitica[];
  porProceso: SerieAnalitica[];
  porCriticidad: SerieAnalitica[];
  porOla: SerieAnalitica[];
  porArea: SerieAnalitica[];
  horasPorProceso: SerieAnalitica[];
  horasPorCamino: SerieAnalitica[];
  topActividades: SerieAnalitica[];
  tendencia: PuntoTendencia[];
  cargaPorResponsable: CargaResponsable[];
}
