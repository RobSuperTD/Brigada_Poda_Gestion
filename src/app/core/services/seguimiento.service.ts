import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Seguimiento, SeguimientoPayload } from '../models/gestion.model';

@Injectable({ providedIn: 'root' })
export class SeguimientoService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apis.backend}/seguimientos`;

  listar(filtro: { desde?: string; hasta?: string; propuesta?: number; proyecto?: number } = {}): Observable<{ items: Seguimiento[]; total: number }> {
    let params = new HttpParams();
    for (const [clave, valor] of Object.entries(filtro)) {
      if (valor !== undefined && valor !== null && valor !== '') params = params.set(clave, String(valor));
    }
    return this.http.get<{ items: Seguimiento[]; total: number }>(this.base, { params });
  }

  crear(payload: SeguimientoPayload): Observable<Seguimiento> {
    return this.http.post<Seguimiento>(this.base, payload);
  }

  actualizar(id: number, payload: SeguimientoPayload): Observable<Seguimiento> {
    return this.http.put<Seguimiento>(`${this.base}/${id}`, payload);
  }

  cambiarEstado(id: number, estado: 'realizado' | 'cancelado', resultado?: string): Observable<Seguimiento> {
    return this.http.patch<Seguimiento>(`${this.base}/${id}/estado`, { estado, resultado });
  }
}
