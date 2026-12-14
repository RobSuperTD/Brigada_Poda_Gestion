import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { AnaliticaPropuestas } from '../models/analitica.model';
import {
  AccionMasivaPayload,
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

  /** Analítica consolidada del alcance: series para las gráficas de la analítica. */
  analitica(filtro: FiltroPropuestas): Observable<AnaliticaPropuestas> {
    const params = this.construirParams(filtro, false);

    return this.http.get<AnaliticaPropuestas>(`${this.baseUrl}/propuestas/analitica`, { params });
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

  cambiarEstado(id: number, payload: CambiarEstadoPayload): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/propuestas/${id}/estado`, payload);
  }

  /** Asigna un miembro de la brigada (por documento) como responsable de la propuesta. */
  asignarResponsable(id: number, responsableDocumento: string): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/propuestas/${id}/responsable`, { responsableDocumento });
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
    if (filtro.busqueda) params = params.set('busqueda', filtro.busqueda);
    if (filtro.criticidad) params = params.set('criticidad', filtro.criticidad);
    if (filtro.area) params = params.set('area', filtro.area);
    if (filtro.subarea) params = params.set('subarea', filtro.subarea);
    if (filtro.soloMiResponsable) params = params.set('soloMiResponsable', 'true');

    // Los filtros de catálogo múltiple viajan como parámetros repetidos.
    for (const estado of filtro.estado ?? []) {
      params = params.append('estado', estado);
    }
    for (const camino of filtro.caminoDecidido ?? []) {
      params = params.append('caminoDecidido', camino);
    }
    for (const camino of filtro.caminoSugerido ?? []) {
      params = params.append('caminoSugerido', camino);
    }
    for (const proceso of filtro.proceso ?? []) {
      params = params.append('proceso', proceso);
    }
    for (const ola of filtro.olaIds ?? []) {
      params = params.append('olaId', String(ola));
    }
    for (const grupo of filtro.grupoDuplicadoIds ?? []) {
      params = params.append('grupoDuplicadoId', String(grupo));
    }
    for (const responsable of filtro.responsables ?? []) {
      params = params.append('responsable', responsable);
    }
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
