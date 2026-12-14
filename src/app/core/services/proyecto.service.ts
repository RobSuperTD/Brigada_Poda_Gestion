import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Proyecto, ProyectoPayload, TipoProyecto } from '../models/gestion.model';

/** Tipos de proyecto y proyectos. `DELETE` inactiva: nada se borra. */
@Injectable({ providedIn: 'root' })
export class ProyectoService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apis.backend;

  tipos(incluirInactivos = false): Observable<{ items: TipoProyecto[]; total: number }> {
    const params = new HttpParams().set('incluirInactivos', incluirInactivos);
    return this.http.get<{ items: TipoProyecto[]; total: number }>(`${this.base}/tipos-proyecto`, { params });
  }

  crearTipo(label: string): Observable<TipoProyecto> {
    return this.http.post<TipoProyecto>(`${this.base}/tipos-proyecto`, { label });
  }

  renombrarTipo(id: number, label: string): Observable<TipoProyecto> {
    return this.http.put<TipoProyecto>(`${this.base}/tipos-proyecto/${id}`, { label });
  }

  inactivarTipo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/tipos-proyecto/${id}`);
  }

  listar(incluirInactivos = false): Observable<{ items: Proyecto[]; total: number }> {
    const params = new HttpParams().set('incluirInactivos', incluirInactivos);
    return this.http.get<{ items: Proyecto[]; total: number }>(`${this.base}/proyectos`, { params });
  }

  crear(payload: ProyectoPayload): Observable<Proyecto> {
    return this.http.post<Proyecto>(`${this.base}/proyectos`, payload);
  }

  actualizar(id: number, payload: ProyectoPayload): Observable<Proyecto> {
    return this.http.put<Proyecto>(`${this.base}/proyectos/${id}`, payload);
  }

  inactivar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/proyectos/${id}`);
  }
}
