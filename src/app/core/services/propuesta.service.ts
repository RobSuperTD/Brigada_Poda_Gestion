import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  AccionMasivaPayload,
  AccionPropuestaPayload,
  CambiarEstadoPayload,
  ClasificarPropuestaPayload,
  CrearPropuestaPayload,
  DecisionJefePayload,
  DetallePropuesta,
  EditarPropuestaPayload,
  FiltroPropuestas,
  GrupoDuplicado,
  GrupoDuplicadoPayload,
  GrupoDuplicadoResumen,
  Propuesta,
  PropuestaJefe,
  ResumenPropuestas,
  RespuestaPaginada,
  ResultadoAccionMasiva,
  SolicitudAprobacionPendiente
} from '../models/propuesta.model';

@Injectable({ providedIn: 'root' })
export class PropuestaService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apis.backend;

  listar(filtro: FiltroPropuestas): Observable<RespuestaPaginada<Propuesta>> {
    const params = this.construirParams(filtro);

    return this.http.get<RespuestaPaginada<Propuesta>>(`${this.baseUrl}/propuestas`, { params });
  }

  /** Listado del equipo del jefe: la respuesta viene anonimizada. */
  listarEquipo(filtro: FiltroPropuestas): Observable<RespuestaPaginada<PropuestaJefe>> {
    const params = this.construirParams({ ...filtro, alcance: 'equipo' });

    return this.http.get<RespuestaPaginada<PropuestaJefe>>(`${this.baseUrl}/propuestas`, { params });
  }

  resumen(filtro: FiltroPropuestas): Observable<ResumenPropuestas> {
    const params = this.construirParams(filtro, false);

    return this.http.get<ResumenPropuestas>(`${this.baseUrl}/propuestas/resumen`, { params });
  }

  obtener(id: number): Observable<DetallePropuesta> {
    return this.http.get<DetallePropuesta>(`${this.baseUrl}/propuestas/${id}`);
  }

  eventos(id: number): Observable<DetallePropuesta['lineaTiempo']> {
    return this.http.get<DetallePropuesta['lineaTiempo']>(`${this.baseUrl}/propuestas/${id}/eventos`);
  }

  crear(payload: CrearPropuestaPayload): Observable<{ idPropuesta: number; olaId: number | null }> {
    return this.http.post<{ idPropuesta: number; olaId: number | null }>(`${this.baseUrl}/propuestas`, payload);
  }

  editar(id: number, payload: EditarPropuestaPayload): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/propuestas/${id}`, payload);
  }

  /** Clasificación del Comité: proceso, camino, criticidad, macroproyecto, duplicados. */
  clasificar(id: number, payload: ClasificarPropuestaPayload): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/propuestas/${id}/clasificacion`, payload);
  }

  asignarAccion(id: number, payload: AccionPropuestaPayload): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/propuestas/${id}/acciones`, payload);
  }

  cambiarEstado(id: number, payload: CambiarEstadoPayload): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/propuestas/${id}/estado`, payload);
  }

  solicitarAprobacion(id: number, comentario?: string | null): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/propuestas/${id}/solicitud-aprobacion`, {
      comentario: comentario ?? null
    });
  }

  /** Decisión del jefe inmediato: la justificación es obligatoria. */
  decidir(id: number, payload: DecisionJefePayload): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/propuestas/${id}/decision`, payload);
  }

  asignarDuplicado(id: number, grupoDuplicadoId: number, confirmarAutoresDistintos = false): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/propuestas/${id}/duplicado`, {
      grupoDuplicadoId,
      confirmarAutoresDistintos
    });
  }

  duplicados(): Observable<GrupoDuplicadoResumen[]> {
    return this.http.get<GrupoDuplicadoResumen[]>(`${this.baseUrl}/propuestas/duplicados`);
  }

  accionesMasivas(payload: AccionMasivaPayload): Observable<ResultadoAccionMasiva[]> {
    return this.http.post<ResultadoAccionMasiva[]>(`${this.baseUrl}/propuestas/acciones-masivas`, payload);
  }

  /** Solicitudes de aprobación pendientes dirigidas al jefe autenticado. */
  aprobacionesPendientes(): Observable<SolicitudAprobacionPendiente[]> {
    return this.http.get<SolicitudAprobacionPendiente[]>(`${this.baseUrl}/propuestas/aprobaciones/pendientes`);
  }

  /** Lista los grupos de duplicados (CRUD del Comité). */
  gruposDuplicados(): Observable<GrupoDuplicado[]> {
    return this.http.get<GrupoDuplicado[]>(`${this.baseUrl}/propuestas/grupos-duplicados`);
  }

  /** Crea un grupo de duplicados. */
  crearGrupoDuplicado(payload: GrupoDuplicadoPayload): Observable<GrupoDuplicado> {
    return this.http.post<GrupoDuplicado>(`${this.baseUrl}/propuestas/grupos-duplicados`, payload);
  }

  /** Edita un grupo de duplicados. */
  editarGrupoDuplicado(id: number, payload: GrupoDuplicadoPayload): Observable<GrupoDuplicado> {
    return this.http.patch<GrupoDuplicado>(`${this.baseUrl}/propuestas/grupos-duplicados/${id}`, payload);
  }

  /** Da de baja un grupo de duplicados (borrado lógico). */
  eliminarGrupoDuplicado(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/propuestas/grupos-duplicados/${id}`);
  }

  /** Exporta el backlog filtrado en Excel (el mismo corte que el listado). */
  exportarXlsx(filtro: FiltroPropuestas): Observable<Blob> {
    const params = this.construirParams(filtro, false);

    return this.http.get(`${this.baseUrl}/propuestas/exportar`, {
      params,
      responseType: 'blob'
    });
  }

  private construirParams(filtro: FiltroPropuestas, incluirPaginacion = true): HttpParams {
    let params = new HttpParams();

    if (incluirPaginacion) {
      params = params.set('page', filtro.page ?? 1).set('pageSize', filtro.pageSize ?? 25);
    }

    if (filtro.alcance) params = params.set('alcance', filtro.alcance);
    if (filtro.estado) params = params.set('estado', filtro.estado);
    if (filtro.busqueda) params = params.set('busqueda', filtro.busqueda);
    if (filtro.caminoDecidido) params = params.set('caminoDecidido', filtro.caminoDecidido);
    if (filtro.caminoSugerido) params = params.set('caminoSugerido', filtro.caminoSugerido);
    if (filtro.criticidad) params = params.set('criticidad', filtro.criticidad);
    if (filtro.proceso) params = params.set('proceso', filtro.proceso);
    if (filtro.area) params = params.set('area', filtro.area);
    if (filtro.subarea) params = params.set('subarea', filtro.subarea);
    if (filtro.grupoDuplicadoId) params = params.set('grupoDuplicadoId', filtro.grupoDuplicadoId);
    if (filtro.olaId) params = params.set('olaId', filtro.olaId);
    if (filtro.requiereAprobacion !== null && filtro.requiereAprobacion !== undefined) {
      params = params.set('requiereAprobacion', filtro.requiereAprobacion);
    }
    if (filtro.horasMesMin !== null && filtro.horasMesMin !== undefined) {
      params = params.set('horasMesMin', filtro.horasMesMin);
    }
    if (filtro.horasMesMax !== null && filtro.horasMesMax !== undefined) {
      params = params.set('horasMesMax', filtro.horasMesMax);
    }
    if (filtro.desde) params = params.set('desde', filtro.desde);
    if (filtro.hasta) params = params.set('hasta', filtro.hasta);
    if (filtro.orden) params = params.set('orden', filtro.orden);
    if (filtro.direccion) params = params.set('direccion', filtro.direccion);

    return params;
  }
}
