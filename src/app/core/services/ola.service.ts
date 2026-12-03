import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { CrearOlaPayload, EditarOlaPayload, Ola } from '../models/ola.model';

@Injectable({ providedIn: 'root' })
export class OlaService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apis.backend;

  listar(): Observable<Ola[]> {
    return this.http.get<Ola[]>(`${this.baseUrl}/olas`);
  }

  activas(): Observable<Ola[]> {
    return this.http.get<Ola[]>(`${this.baseUrl}/olas/activas`);
  }

  obtener(id: number): Observable<Ola> {
    return this.http.get<Ola>(`${this.baseUrl}/olas/${id}`);
  }

  crear(payload: CrearOlaPayload): Observable<Ola> {
    return this.http.post<Ola>(`${this.baseUrl}/olas`, payload);
  }

  editar(id: number, payload: EditarOlaPayload): Observable<Ola> {
    return this.http.patch<Ola>(`${this.baseUrl}/olas/${id}`, payload);
  }

  cerrar(id: number): Observable<Ola> {
    return this.http.patch<Ola>(`${this.baseUrl}/olas/${id}/cerrar`, {});
  }
}
