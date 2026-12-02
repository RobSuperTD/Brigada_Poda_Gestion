export interface CatalogoItem {
  id: number;
  valor: string;
  descripcion: string | null;
  tipo?: string | null;
  idArea?: number | null;
  puntajeMinimo?: number | null;
}

export type TipoCatalogo =
  | 'area'
  | 'subarea'
  | 'nivel'
  | 'proceso'
  | 'herramienta'
  | 'camino'
  | 'categoria'
  | 'tiposituacion'
  | 'frecuencia'
  | 'control'
  | 'afectacion'
  | 'criticidad'
  | 'grupoduplicado';
