export interface PoblacionFoco {
  tipo: 'area' | 'subarea' | 'nivel' | 'miembro_comite';
  valor: string;
}

export interface Ola {
  idOla: number;
  nombre: string;
  descripcion?: string | null;
  fechaInicio: string;
  fechaFin: string;
  estado: 'programada' | 'activa' | 'cerrada';
  fechaCierre?: string | null;
  cantidadPropuestas: number;
  poblacionFoco: PoblacionFoco[];
}
