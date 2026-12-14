import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { Funcionalidades } from '../models/gestion.model';

/** Todo apagado: es lo que el backend responde por defecto (tanda 3 §1.1). */
const TODAS_APAGADAS: Funcionalidades = {
  formularioPoda: false,
  edicionAutor: false,
  olas: false,
  aprobacionJefe: false,
  misPropuestas: false,
  derivacionCamino: false,
  cambioEstadoManual: false,
  caminoDecidido: false
};

/**
 * Funcionalidades habilitadas por el backend (`GET /api/config/funcionalidades`). El endpoint exige sesión, así
 * que se consulta después de entrar y se guarda para toda la sesión. Mientras no se conozcan se asume todo apagado.
 */
@Injectable({ providedIn: 'root' })
export class FuncionalidadesService {
  private readonly http = inject(HttpClient);
  private peticion$: Observable<Funcionalidades> | null = null;

  readonly flags = signal<Funcionalidades>(TODAS_APAGADAS);
  readonly cargadas = signal(false);

  /** Carga una sola vez por sesión y comparte la respuesta. */
  asegurar(): Observable<Funcionalidades> {
    if (this.cargadas()) return of(this.flags());

    this.peticion$ ??= this.http
      .get<{ funcionalidades: Partial<Funcionalidades> }>(`${environment.apis.backend}/config/funcionalidades`)
      .pipe(
        map(respuesta => ({ ...TODAS_APAGADAS, ...respuesta.funcionalidades })),
        tap(flags => {
          this.flags.set(flags);
          this.cargadas.set(true);
        }),
        catchError(() => {
          this.peticion$ = null;
          return of(TODAS_APAGADAS);
        }),
        shareReplay(1)
      );

    return this.peticion$;
  }

  habilitada(nombre: keyof Funcionalidades): boolean {
    return this.flags()[nombre];
  }

  /** Olvida lo cargado (al cerrar sesión). */
  reiniciar(): void {
    this.peticion$ = null;
    this.cargadas.set(false);
    this.flags.set(TODAS_APAGADAS);
  }
}
