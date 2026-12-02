import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { Perfil } from '../models/perfil.model';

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
}
