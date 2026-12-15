import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { Perfil } from '../models/perfil.model';

/** Códigos de permiso de SuperIdentity (aplicación 58). */
export const PERMISO_GESTIONAR = 'GESTIONAR_PROPUESTAS_PODA';
export const PERMISO_LIDER = 'GESTIONAR_PROPUESTAS_PODA_LIDER';

@Injectable({ providedIn: 'root' })
export class PerfilService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apis.backend;

  readonly perfil = signal<Perfil | null>(null);

  cargar(): Observable<Perfil> {
    return this.http.get<Perfil>(`${this.baseUrl}/me`).pipe(tap(perfil => this.perfil.set(perfil)));
  }

  tienePermiso(permiso: string): boolean {
    return this.perfil()?.permisos?.includes(permiso) ?? false;
  }

  /** Brigada y administrador: permiso 923, gestión completa. */
  esBrigada(): boolean {
    return this.tienePermiso(PERMISO_GESTIONAR);
  }

  /** Permiso 924: puede ver «Gestionar decisiones» (que solo muestra las propuestas donde es líder). */
  puedeLider(): boolean {
    return this.tienePermiso(PERMISO_LIDER);
  }
}
