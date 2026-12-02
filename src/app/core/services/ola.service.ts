import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Ola } from '../models/ola.model';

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
}
