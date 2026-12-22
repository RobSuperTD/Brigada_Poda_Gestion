import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  DecisionLiderPayload,
  EventoGestion,
  FiltroGestion,
  ImpactoGestion,
  ListaGestion,
  OpcionesFiltroGestion,
  PropuestaDetalleGestion,
  RechazoAsignacionPayload,
  ResultadoEnBloquePropuesta,
  ResumenGestion
} from '../models/gestion.model';

/** API de gestión de propuestas (flujo nuevo). El `id` es el ID de respuesta de Forms. */
@Injectable({ providedIn: 'root' })
export class GestionService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apis.backend}/propuestas`;

  listar(filtro: FiltroGestion): Observable<ListaGestion> {
    return this.http.get<ListaGestion>(this.base, { params: this.params(filtro) });
  }

  /** Tarjetas de estadísticas: mismos filtros y alcance que el listado, sin paginar. */
  resumen(filtro: FiltroGestion): Observable<ResumenGestion> {
    return this.http.get<ResumenGestion>(`${this.base}/resumen`, { params: this.params(filtro) });
  }

  /** Opciones de los filtros de columna que dependen de los datos (líderes). Solo la brigada. */
  opcionesFiltro(): Observable<OpcionesFiltroGestion> {
    return this.http.get<OpcionesFiltroGestion>(`${this.base}/opciones-filtro`);
  }

  obtener(id: string): Observable<PropuestaDetalleGestion> {
    return this.http.get<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}`);
  }

  eventos(id: string, tipos: string[] = []): Observable<{ items: EventoGestion[]; total: number }> {
    let params = new HttpParams();
    tipos.forEach(tipo => (params = params.append('tipos', tipo)));
    return this.http.get<{ items: EventoGestion[]; total: number }>(`${this.base}/${encodeURIComponent(id)}/eventos`, { params });
  }

  decisionBrigada(id: string, camino: string): Observable<PropuestaDetalleGestion> {
    return this.http.patch<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}/decision-brigada`, { camino });
  }

  /**
   * Decisión del líder (R-DEC-11 y R-DEC-12): además del camino, la justificación (obligatoria) y la estimación de
   * coste laboral (personas afectadas y horas al mes **por persona**), también obligatorias.
   */
  decisionLider(id: string, datos: DecisionLiderPayload): Observable<PropuestaDetalleGestion> {
    return this.http.patch<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}/decision-lider`, {
      camino: datos.camino,
      justificacion: datos.justificacion,
      cantidadPersonas: datos.cantidadPersonas,
      horasMes: datos.horasMes
    });
  }

  /**
   * Rechazo de la asignación (R-DEC-13 y R-DEC-14): la justificación siempre y el nuevo líder solo cuando el líder
   * no llegó por un proyecto (si llegó por un proyecto, lo decide la brigada). No devuelve el detalle: quien rechaza
   * deja de ver la propuesta.
   */
  rechazarAsignacion(id: string, datos: RechazoAsignacionPayload): Observable<{ rechazada: boolean }> {
    const cuerpo: { justificacion: string; documentoNuevoLider?: string } = { justificacion: datos.justificacion };
    if (datos.documentoNuevoLider) cuerpo.documentoNuevoLider = datos.documentoNuevoLider;
    return this.http.post<{ rechazada: boolean }>(`${this.base}/${encodeURIComponent(id)}/rechazar-asignacion`, cuerpo);
  }

  /**
   * Impacto y cierre en un solo paso (R-IMP-01): personas afectadas y horas al mes **por persona**, obligatorias
   * siempre (también con la decisión final «mantener»). Solo desde «En seguimiento».
   */
  cerrar(id: string, datos: ImpactoGestion): Observable<PropuestaDetalleGestion> {
    return this.http.post<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}/cerrar`, {
      cantidadPersonas: datos.personas,
      horasMes: datos.horasMes
    });
  }

  /**
   * «Pasar a seguimiento»: la brigada mueve la propuesta de «En proceso» a «En seguimiento» y se crea el
   * seguimiento. La fecha y la hora son opcionales: si no se envían, las calcula el backend (§5.3).
   */
  pasarSeguimiento(id: string, fechaSeguimiento?: string): Observable<PropuestaDetalleGestion> {
    return this.http.post<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}/pasar-seguimiento`, fechaSeguimiento ? { fechaSeguimiento } : {});
  }

  responsable(id: string, documento: string): Observable<PropuestaDetalleGestion> {
    return this.http.patch<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}/responsable`, { documento });
  }

  lider(id: string, documento: string): Observable<PropuestaDetalleGestion> {
    return this.http.patch<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}/lider`, { documento });
  }

  /** Asigna el proyecto de la propuesta (uno solo; `null` lo quita). Reemplaza el anterior. */
  proyecto(id: string, idProyecto: number | null): Observable<PropuestaDetalleGestion> {
    return this.http.put<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}/proyecto`, { idProyecto });
  }

  comentar(id: string, comentario: string): Observable<PropuestaDetalleGestion> {
    return this.http.post<PropuestaDetalleGestion>(`${this.base}/${encodeURIComponent(id)}/comentarios`, { comentario });
  }

  /** Acción en bloque: cada propuesta va en su propia transacción y el resultado dice cuáles salieron bien. */
  enBloque(
    accion: 'responsable' | 'proyecto' | 'decision-brigada',
    cuerpo: { ids: string[]; documento?: string; camino?: string; idProyecto?: number }
  ): Observable<{ resultados: ResultadoEnBloquePropuesta[] }> {
    return this.http.post<{ resultados: ResultadoEnBloquePropuesta[] }>(`${this.base}/bulk/${accion}`, cuerpo);
  }

  /** Invalida el caché de Snowflake y vuelve a leer (solo la brigada). */
  refrescar(): Observable<{ filas: number; fichasHuerfanas: number }> {
    return this.http.post<{ filas: number; fichasHuerfanas: number }>(
      `${environment.apis.backend}/admin/propuestas/refrescar`,
      {}
    );
  }

  private params(filtro: FiltroGestion): HttpParams {
    let params = new HttpParams();
    const simples: [string, unknown][] = [
      ['alcance', filtro.alcance],
      ['busqueda', filtro.busqueda],
      ['desde', filtro.desde],
      ['hasta', filtro.hasta],
      ['horasMesMin', filtro.horasMesMin],
      ['horasMesMax', filtro.horasMesMax],
      ['orden', filtro.orden],
      ['direccion', filtro.direccion],
      ['page', filtro.page],
      ['pageSize', filtro.pageSize]
    ];
    for (const [clave, valor] of simples) {
      if (valor !== undefined && valor !== null && valor !== '') params = params.set(clave, String(valor));
    }

    const listas: [string, (string | number)[] | undefined][] = [
      ['estado', filtro.estado],
      ['decisionUsuario', filtro.decisionUsuario],
      ['decisionBrigada', filtro.decisionBrigada],
      ['decisionLider', filtro.decisionLider],
      ['decisionFinal', filtro.decisionFinal],
      ['lider', filtro.lider],
      ['responsable', filtro.responsable],
      ['proyecto', filtro.proyecto]
    ];
    for (const [clave, valores] of listas) {
      valores?.forEach(valor => (params = params.append(clave, String(valor))));
    }

    return params;
  }
}
