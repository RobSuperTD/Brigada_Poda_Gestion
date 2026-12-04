import { Propuesta, PropuestaJefe } from '../models/propuesta.model';

/** Campo por el que se agrupan las filas de una tabla. */
export type CampoAgrupacion =
  | 'autor'
  | 'estado'
  | 'ola'
  | 'caminosugerido'
  | 'caminodecidido'
  | 'criticidad'
  | 'proceso'
  | 'responsable';

/** Etiquetas legibles de los campos de agrupación. */
export const ETIQUETAS_AGRUPACION: Record<CampoAgrupacion, string> = {
  autor: 'Autor',
  estado: 'Estado',
  ola: 'Ola',
  caminosugerido: 'Camino sugerido',
  caminodecidido: 'Camino decidido',
  criticidad: 'Criticidad',
  proceso: 'Proceso',
  responsable: 'Responsable'
};

/** Un grupo de filas dentro de la tabla. */
export interface GrupoTabla<T> {
  /** Clave estable del grupo (valor técnico). */
  clave: string;
  /** Rótulo legible del grupo. */
  etiqueta: string;
  /** Filas del grupo. */
  filas: T[];
}

/**
 * Agrupa las filas de la tabla por el campo indicado. La agrupación se aplica sobre los
 * registros de la página actual: dentro de cada grupo se conserva el orden de la tabla.
 *
 * Las filas sin valor en el campo agrupado se agrupan al final, con la etiqueta «Sin …».
 */
export function agruparFilas<T extends Propuesta | PropuestaJefe>(
  filas: T[],
  campo: CampoAgrupacion | ''
): GrupoTabla<T>[] {
  if (!campo) {
    return [];
  }

  const grupos = new Map<string, GrupoTabla<T>>();

  for (const fila of filas) {
    const { clave, etiqueta } = valorGrupo(fila, campo);

    const existente = grupos.get(clave);
    if (existente) {
      existente.filas.push(fila);
    } else {
      grupos.set(clave, { clave, etiqueta, filas: [fila] });
    }
  }

  return Array.from(grupos.values());
}

/** Calcula la clave y la etiqueta legible del grupo al que pertenece una fila. */
function valorGrupo(fila: Propuesta | PropuestaJefe, campo: CampoAgrupacion): { clave: string; etiqueta: string } {
  switch (campo) {
    case 'autor': {
      const autor = 'nombreCreador' in fila ? fila.nombreCreador : (fila as PropuestaJefe).autor;
      return autor
        ? { clave: autor, etiqueta: autor }
        : { clave: '', etiqueta: 'Sin autor' };
    }
    case 'estado':
      return fila.estadoPropuesta
        ? { clave: fila.estadoPropuesta, etiqueta: fila.estadoPropuestaLabel ?? fila.estadoPropuesta }
        : { clave: '', etiqueta: 'Sin estado' };
    case 'ola':
      return fila.olaId
        ? { clave: String(fila.olaId), etiqueta: fila.olaNombre ?? `Ola ${fila.olaId}` }
        : { clave: '', etiqueta: 'Sin ola' };
    case 'caminosugerido':
      return fila.caminoSugerido
        ? { clave: fila.caminoSugerido, etiqueta: fila.caminoSugeridoLabel ?? fila.caminoSugerido }
        : { clave: '', etiqueta: 'Sin camino sugerido' };
    case 'caminodecidido':
      return fila.caminoDecidido
        ? { clave: fila.caminoDecidido, etiqueta: fila.caminoDecididoLabel ?? fila.caminoDecidido }
        : { clave: '', etiqueta: 'Sin camino decidido' };
    case 'criticidad':
      return fila.criticidad
        ? { clave: fila.criticidad, etiqueta: fila.criticidadLabel ?? fila.criticidad }
        : { clave: '', etiqueta: 'Sin criticidad' };
    case 'proceso':
      return fila.proceso
        ? { clave: fila.proceso, etiqueta: fila.procesoLabel ?? fila.proceso }
        : { clave: '', etiqueta: 'Sin proceso' };
    case 'responsable':
      return fila.responsable
        ? { clave: fila.responsable, etiqueta: fila.responsable }
        : { clave: '', etiqueta: 'Sin responsable' };
    default:
      return { clave: '', etiqueta: 'Sin agrupar' };
  }
}
