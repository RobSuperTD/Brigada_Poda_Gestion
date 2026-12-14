import { CaminoGestion } from '../models/gestion.model';

export const ETIQUETAS_ESTADO: Record<string, string> = {
  nueva: 'Nueva',
  en_revision: 'En revisión',
  en_proceso: 'En proceso',
  cerrada: 'Cerrada'
};

export const ETIQUETAS_CAMINO: Record<string, string> = {
  eliminar: 'Eliminar',
  simplificar: 'Simplificar',
  automatizar: 'Automatizar',
  aclarar_procedimiento: 'Aclarar procedimiento',
  mantener: 'Mantener',
  no_se: 'No sé'
};

/** Valores que puede registrar la brigada o el líder (R-DEC-05). */
export const CAMINOS_DECISION: CaminoGestion[] = [
  'eliminar',
  'simplificar',
  'automatizar',
  'aclarar_procedimiento',
  'mantener'
];

/** Valores válidos de la confirmación tras «aclarar procedimiento». */
export const CAMINOS_CONFIRMACION: CaminoGestion[] = ['eliminar', 'simplificar', 'automatizar', 'mantener'];

export function etiquetaEstado(codigo?: string | null): string {
  return codigo ? (ETIQUETAS_ESTADO[codigo] ?? codigo) : '—';
}

export function etiquetaCamino(codigo?: string | null): string {
  return codigo ? (ETIQUETAS_CAMINO[codigo] ?? codigo) : '—';
}

export const OPCIONES_ESTADO = Object.entries(ETIQUETAS_ESTADO).map(([valor, etiqueta]) => ({ valor, etiqueta }));

export const OPCIONES_CAMINO = Object.entries(ETIQUETAS_CAMINO).map(([valor, etiqueta]) => ({ valor, etiqueta }));

/** Una decisión que exige personas y horas/mes para cerrar (R-CIERRE-02). */
export function exigeImpacto(decisionFinal?: string | null): boolean {
  return decisionFinal === 'eliminar' || decisionFinal === 'simplificar' || decisionFinal === 'automatizar';
}
