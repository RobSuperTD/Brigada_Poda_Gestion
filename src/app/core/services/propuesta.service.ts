import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  CrearPropuestaPayload,
  DetallePropuesta,
  EditarPropuestaPayload,
  EventoPropuesta,
  FiltroPropuestas,
  Propuesta,
  RespuestaPaginada
} from '../models/propuesta.model';

@Injectable({ providedIn: 'root' })
export class PropuestaService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apis.backend;

  listar(filtro: FiltroPropuestas): Observable<RespuestaPaginada<Propuesta>> {
    let params = new HttpParams()
      .set('page', filtro.page ?? 1)
      .set('pageSize', filtro.pageSize ?? 25);

    if (filtro.alcance) params = params.set('alcance', filtro.alcance);
    if (filtro.estado) params = params.set('estado', filtro.estado);
    if (filtro.busqueda) params = params.set('busqueda', filtro.busqueda);
    if (filtro.requiereAprobacion !== null && filtro.requiereAprobacion !== undefined) {
      params = params.set('requiereAprobacion', filtro.requiereAprobacion);
    }
    if (filtro.desde) params = params.set('desde', filtro.desde);
    if (filtro.hasta) params = params.set('hasta', filtro.hasta);

    return this.http.get<RespuestaPaginada<Propuesta>>(`${this.baseUrl}/propuestas`, { params });
  }

  obtener(id: number): Observable<DetallePropuesta> {
    return this.http.get<DetallePropuesta>(`${this.baseUrl}/propuestas/${id}`);
  }

  eventos(id: number): Observable<EventoPropuesta[]> {
    return this.http.get<EventoPropuesta[]>(`${this.baseUrl}/propuestas/${id}/eventos`);
  }

  crear(payload: CrearPropuestaPayload): Observable<{ idPropuesta: number; olaId: number | null }> {
    return this.http.post<{ idPropuesta: number; olaId: number | null }>(`${this.baseUrl}/propuestas`, payload);
  }

  editar(id: number, payload: EditarPropuestaPayload): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/propuestas/${id}`, payload);
  }
}
