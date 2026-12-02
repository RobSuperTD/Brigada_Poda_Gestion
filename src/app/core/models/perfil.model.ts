export interface Perfil {
  documento: string;
  nombre: string;
  correo?: string | null;
  cargo?: string | null;
  nivel?: string | null;
  area?: string | null;
  subarea?: string | null;
  rol?: string | null;
  esMiembroComite: boolean;
  esJefeInmediato: boolean;
  cantidadColaboradores: number;
  permisos: string[];
}
