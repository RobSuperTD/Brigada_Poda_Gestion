import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { MiembroBrigada, PersonaActiva } from '../models/gestion.model';

@Injectable({ providedIn: 'root' })
export class PersonaService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apis.backend;

  /** Búsqueda en todo el personal activo por nombre o cédula. Nunca devuelve el correo. */
  buscar(texto: string, limite = 20): Observable<{ items: PersonaActiva[]; total: number }> {
    const params = new HttpParams().set('q', texto).set('limite', limite);
    return this.http.get<{ items: PersonaActiva[]; total: number }>(`${this.base}/personas`, { params });
  }

  /**
   * Lista de líderes (R-LID-03): sale de la estructura organizacional y viene completa, sin paginar y ordenada por
   * nombre. La UI la carga una vez por pantalla y filtra en el navegador (por nombre, cargo, área o cédula).
   */
  lideres(): Observable<{ items: PersonaActiva[]; total: number }> {
    return this.http.get<{ items: PersonaActiva[]; total: number }>(`${this.base}/lideres`);
  }

  miembrosBrigada(): Observable<{ items: MiembroBrigada[]; total: number }> {
    return this.http.get<{ items: MiembroBrigada[]; total: number }>(`${this.base}/miembros-brigada`);
  }
}
