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
  /** Códigos de permiso de SuperIdentity (GESTIONAR_PROPUESTAS_PODA…) más los internos del modo heredado. */
  permisos: string[];
  /** Nombres de rol (informativos: las pantallas se deciden por permisos). */
  roles?: string[];
}
