import { HttpErrorResponse } from '@angular/common/http';

/** Error normalizado de la API (envoltorio §9.2 de la especificación). */
export interface ErrorApi {
  codigo: string;
  mensaje: string;
  detalles: { campo: string; mensaje: string }[];
  estado: number;
}

/**
 * Extrae el error del envelope de la API para mostrarlo en la UI.
 * El backend responde siempre { error: { code, message, details } }.
 */
export function extraerErrorApi(error: unknown): ErrorApi {
  const fallback: ErrorApi = {
    codigo: 'ERROR_DESCONOCIDO',
    mensaje: 'Ocurrió un error inesperado. Intente nuevamente.',
    detalles: [],
    estado: 0
  };

  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }

  const envelope = error.error as { error?: { code?: string; message?: string; details?: { field?: string; message?: string }[] } };
  const detalle = envelope?.error;

  if (!detalle) {
    return {
      ...fallback,
      mensaje: error.status === 0
        ? 'No hay conexión con el servidor. Verifique su red e intente nuevamente.'
        : fallback.mensaje,
      estado: error.status
    };
  }

  return {
    codigo: detalle.code ?? fallback.codigo,
    mensaje: detalle.message ?? fallback.mensaje,
    detalles: (detalle.details ?? []).map(d => ({
      campo: d.field ?? '',
      mensaje: d.message ?? ''
    })),
    estado: error.status
  };
}

/** Busca un valor de detalle por nombre de campo (por ejemplo `olaNombre`). */
export function valorDetalle(error: ErrorApi, campo: string): string | null {
  return error.detalles.find(d => d.campo === campo)?.mensaje ?? null;
}
