import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';

/** Rol de negocio de un usuario simulado. */
export type RolUsuarioFake = 'COLABORADOR' | 'COMITE' | 'JEFE' | 'JEFE_COMITE';

/** Usuario simulado disponible en el proveedor de autenticación fake. */
export interface UsuarioFake {
  documento: string;
  nombre: string;
  correo?: string | null;
  cargo?: string | null;
  nivel?: string | null;
  area?: string | null;
  subarea?: string | null;
  rol: RolUsuarioFake;
  esMiembroComite: boolean;
  esJefe: boolean;
  documentoJefe?: string | null;
  colaboradores: string[];
}

/**
 * Usuarios simulados del backend (solo cuando el proveedor de autenticación fake está
 * activo). Permite cambiar de actor desde la interfaz para probar los flujos.
 */
@Injectable({ providedIn: 'root' })
export class UsuariosFakeService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apis.backend;

  /** Usuarios simulados disponibles (vacío si el proveedor fake no está activo). */
  readonly usuarios = signal<UsuarioFake[]>([]);

  /** Indica si el backend está en modo fake. */
  readonly habilitado = signal(false);

  cargar(): Observable<{ habilitado: boolean; usuarios: UsuarioFake[] }> {
    return this.http
      .get<{ habilitado: boolean; usuarios: UsuarioFake[] }>(`${this.baseUrl}/auth/usuarios-fake`)
      .pipe(
        tap(respuesta => {
          this.usuarios.set(respuesta.usuarios ?? []);
          this.habilitado.set(respuesta.habilitado && (respuesta.usuarios?.length ?? 0) > 0);
        })
      );
  }
}
