import { CaminoGestion, EstimacionCosteLaboral } from '../models/gestion.model';

export const ETIQUETAS_ESTADO: Record<string, string> = {
  nueva: 'Nueva',
  en_revision: 'En revisión',
  en_proceso: 'En proceso',
  en_seguimiento: 'En seguimiento',
  cerrada: 'Cerrada'
};

export const ETIQUETAS_CAMINO: Record<string, string> = {
  eliminar: 'Eliminar',
  simplificar: 'Simplificar',
  aclarar_procedimiento: 'Aclarar procedimiento',
  mantener: 'Mantener',
  no_se: 'No sé'
};

/** Valores que puede registrar la brigada o el líder (R-DEC-05). */
export const CAMINOS_DECISION: CaminoGestion[] = [
  'eliminar',
  'simplificar',
  'aclarar_procedimiento',
  'mantener'
];

/** Valores válidos de la confirmación tras «aclarar procedimiento». */
export const CAMINOS_CONFIRMACION: CaminoGestion[] = ['eliminar', 'simplificar', 'mantener'];

export function etiquetaEstado(codigo?: string | null): string {
  return codigo ? (ETIQUETAS_ESTADO[codigo] ?? codigo) : '—';
}

export function etiquetaCamino(codigo?: string | null): string {
  return codigo ? (ETIQUETAS_CAMINO[codigo] ?? codigo) : '—';
}

export const OPCIONES_ESTADO = Object.entries(ETIQUETAS_ESTADO).map(([valor, etiqueta]) => ({ valor, etiqueta }));

export const OPCIONES_CAMINO = Object.entries(ETIQUETAS_CAMINO).map(([valor, etiqueta]) => ({ valor, etiqueta }));

/**
 * El impacto y cierre se exige **siempre** (R-IMP-02), con cualquier decisión final, «mantener» incluida: es la
 * confirmación de la brigada antes de cerrar. Ya no depende de la decisión.
 */
export function impactoValido(personas?: number | null, horasMes?: number | null): boolean {
  return estimacionValida(personas, horasMes);
}

/** La justificación del líder: de 10 a 2 000 caracteres (R-DEC-11). */
export const JUSTIFICACION_MINIMO = 10;
export const JUSTIFICACION_MAXIMO = 2000;

/** La justificación es válida si tiene entre 10 y 2 000 caracteres. */
export function justificacionValida(texto?: string | null): boolean {
  const largo = (texto ?? '').trim().length;
  return largo >= JUSTIFICACION_MINIMO && largo <= JUSTIFICACION_MAXIMO;
}

/** La estimación de coste laboral: personas enteras mayores que 0 y horas al mes por persona mayores que 0 (R-DEC-12). */
export function estimacionValida(personas?: number | null, horasMes?: number | null): boolean {
  return Number.isInteger(personas) && (personas ?? 0) > 0 && (horasMes ?? 0) > 0;
}

/** Total de horas al mes de la estimación: personas × horas al mes por persona. */
export function totalHorasCoste(estimacion?: EstimacionCosteLaboral | null): number | null {
  if (!estimacion) return null;

  const personas = estimacion.personas ?? 0;
  const horas = estimacion.horasMes ?? 0;
  if (personas <= 0 || horas <= 0) return null;
  return personas * horas;
}

/** Un número sin decimales de sobra: 3, 12.5, 0.25… */
export function formatearDecimal(valor: number): string {
  return Number.isInteger(valor) ? String(valor) : String(Math.round(valor * 100) / 100);
}

/** La estimación de coste laboral como se muestra: «N personas × H h/mes por persona = T h/mes en total». */
export function textoEstimacionCoste(estimacion?: EstimacionCosteLaboral | null): string {
  const total = totalHorasCoste(estimacion);
  if (!estimacion || total === null) return '—';

  const personas = formatearDecimal(estimacion.personas ?? 0);
  const horas = formatearDecimal(estimacion.horasMes ?? 0);
  return `${personas} persona(s) × ${horas} h/mes por persona = ${formatearDecimal(total)} h/mes en total`;
}
