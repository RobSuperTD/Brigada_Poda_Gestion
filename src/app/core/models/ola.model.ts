export interface PoblacionFoco {
  tipo: 'area' | 'subarea' | 'nivel' | 'miembro_comite';
  valor: string;
  tipoLabel?: string | null;
  valorLabel?: string | null;
}

export interface Ola {
  idOla: number;
  nombre: string;
  descripcion?: string | null;
  fechaInicio: string;
  fechaFin: string;
  estado: 'programada' | 'activa' | 'cerrada';
  estadoLabel?: string | null;
  fechaCierre?: string | null;
  cantidadPropuestas: number;
  poblacionFoco: PoblacionFoco[];
}

/** Payload de creación de una ola (US-OL-01). */
export interface CrearOlaPayload {
  nombre: string;
  descripcion?: string | null;
  fechaInicio: string;
  fechaFin: string;
  poblacionFoco: PoblacionFoco[];
  confirmarCierre: boolean;
}

/** Payload de edición de una ola (US-OL-02). */
export interface EditarOlaPayload {
  nombre?: string | null;
  descripcion?: string | null;
  fechaInicio?: string | null;
  fechaFin?: string | null;
  poblacionFoco?: PoblacionFoco[] | null;
}

/** Tipos de filtro válidos para la población foco de una ola. */
export const TIPOS_POBLACION_FOCO: { valor: PoblacionFoco['tipo']; texto: string }[] = [
  { valor: 'area', texto: 'Área' },
  { valor: 'subarea', texto: 'Subárea' },
  { valor: 'nivel', texto: 'Nivel' },
  { valor: 'miembro_comite', texto: 'Solo miembros del Comité' }
];
