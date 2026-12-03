export interface CatalogoItem {
  id: number;
  valor: string;
  /** Texto legible que se muestra al usuario final. */
  label: string;
  descripcion: string | null;
  tipo?: string | null;
  tipoLabel?: string | null;
  idArea?: number | null;
  puntajeMinimo?: number | null;
}

/** Subárea de la fuente organizacional externa. */
export interface SubareaOrganizacion {
  subarea: string;
  label: string;
}

/** Área de la fuente organizacional externa, con sus subáreas. */
export interface AreaOrganizacion {
  area: string;
  label: string;
  subareas: SubareaOrganizacion[];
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
  | 'grupoduplicado'
  | 'tipocategoria'
  | 'tipoevento'
  | 'estadosolicitudaprobacion'
  | 'estadopropuesta'
  | 'estadoola'
  | 'tipoproceso'
  | 'miembrocomite';
