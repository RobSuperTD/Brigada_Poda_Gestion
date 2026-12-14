import { PropuestaGestion } from '../models/gestion.model';
import { etiquetaCamino, etiquetaEstado } from './gestion.util';
import { GrupoTabla } from './agrupacion-tabla.util';

/** Campo por el que se agrupan las filas de las tablas del flujo nuevo (tanda 3 §2.9). */
export type CampoAgrupacionGestion =
  | 'autor'
  | 'estado'
  | 'decisionusuario'
  | 'decisionbrigada'
  | 'decisionlider'
  | 'decisionfinal'
  | 'lider'
  | 'responsable';

export const ETIQUETAS_AGRUPACION_GESTION: Record<CampoAgrupacionGestion, string> = {
  autor: 'Autor',
  estado: 'Estado',
  decisionusuario: 'Decisión usuario',
  decisionbrigada: 'Decisión brigada',
  decisionlider: 'Decisión líder',
  decisionfinal: 'Decisión final',
  lider: 'Líder',
  responsable: 'Responsable'
};

/**
 * Agrupa las filas de la página actual por el campo indicado (igual que `agruparFilas` en el flujo anterior):
 * dentro de cada grupo se conserva el orden de la tabla y las filas sin valor van en su propio grupo «Sin …».
 */
export function agruparGestion(filas: PropuestaGestion[], campo: CampoAgrupacionGestion | ''): GrupoTabla<PropuestaGestion>[] {
  if (!campo) return [];

  const grupos = new Map<string, GrupoTabla<PropuestaGestion>>();
  for (const fila of filas) {
    const { clave, etiqueta } = valorGrupo(fila, campo);
    const existente = grupos.get(clave);
    if (existente) existente.filas.push(fila);
    else grupos.set(clave, { clave, etiqueta, filas: [fila] });
  }

  return Array.from(grupos.values());
}

function valorGrupo(f: PropuestaGestion, campo: CampoAgrupacionGestion): { clave: string; etiqueta: string } {
  const camino = (codigo: string | null | undefined, vacio: string) =>
    codigo ? { clave: codigo, etiqueta: etiquetaCamino(codigo) } : { clave: '', etiqueta: vacio };

  switch (campo) {
    case 'autor':
      return f.autor?.nombre ? { clave: f.autor.nombre, etiqueta: f.autor.nombre } : { clave: '', etiqueta: 'Sin autor' };
    case 'estado': {
      const sin = f.estado === 'nueva' && f.sinGestionar;
      return { clave: sin ? 'sin_gestionar' : f.estado, etiqueta: sin ? 'Sin gestionar' : etiquetaEstado(f.estado) };
    }
    case 'decisionusuario':
      return camino(f.decisionUsuario, 'Sin decisión del usuario');
    case 'decisionbrigada':
      return camino(f.decisionBrigada, 'Sin decisión de la brigada');
    case 'decisionlider':
      return camino(f.decisionLider, 'Sin decisión del líder');
    case 'decisionfinal':
      return camino(f.decisionFinal, 'Sin decisión final');
    case 'lider':
      return f.lider?.nombre ? { clave: f.lider.documento ?? f.lider.nombre, etiqueta: f.lider.nombre } : { clave: '', etiqueta: 'Sin líder' };
    case 'responsable':
      return f.responsable?.nombre
        ? { clave: f.responsable.documento ?? f.responsable.nombre, etiqueta: f.responsable.nombre }
        : { clave: '', etiqueta: 'Sin responsable' };
  }
}
