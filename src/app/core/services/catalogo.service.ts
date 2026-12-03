import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { AreaOrganizacion, CatalogoItem, TipoCatalogo } from '../models/catalogo.model';

/**
 * Cache en memoria de los catalogos maestros: son datos de baja variabilidad y los consume
 * casi todas las pantallas (formulario, filtros, tabla).
 */
@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apis.backend;
  private readonly cache = new Map<TipoCatalogo, CatalogoItem[]>();

  readonly cargando = signal(false);

  listar(tipo: TipoCatalogo): Observable<CatalogoItem[]> {
    const cached = this.cache.get(tipo);
    if (cached) {
      return new Observable<CatalogoItem[]>(subscriber => {
        subscriber.next(cached);
        subscriber.complete();
      });
    }

    this.cargando.set(true);

    return this.http.get<CatalogoItem[]>(`${this.baseUrl}/catalogos/${tipo}`).pipe(
      tap(items => {
        this.cache.set(tipo, items);
        this.cargando.set(false);
      })
    );
  }

  /**
   * Áreas y subáreas de la organización. Vienen de la fuente organizacional externa
   * (no de la base de datos de la aplicación) y llegan jerarquizadas: cada área con sus
   * subáreas.
   */
  areas(): Observable<AreaOrganizacion[]> {
    return this.http.get<AreaOrganizacion[]>(`${this.baseUrl}/organizacion/areas`);
  }

  limpiarCache(): void {
    this.cache.clear();
  }
}
