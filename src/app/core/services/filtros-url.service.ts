import { Injectable, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { FiltroPropuestas } from '../models/propuesta.model';

/**
 * Estado de los filtros del backlog en la URL (query params).
 * Permite compartir un corte de trabajo con un enlace y conserva el filtro al recargar.
 */
@Injectable({ providedIn: 'root' })
export class FiltrosUrlService {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Filtros leídos de la URL. */
  readonly filtros = signal<Partial<FiltroPropuestas>>({});

  constructor() {
    this.filtros.set(this.leerDeUrl());
  }

  /**
   * Escribe los filtros en la query string.
   * Se reemplazan (no se acumulan) para que la URL sea siempre un estado limpio.
   */
  escribir(filtros: Partial<FiltroPropuestas>, opciones?: { replaceUrl?: boolean }): void {
    const params: Record<string, string> = {};

    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor === null || valor === undefined || valor === '') {
        continue;
      }

      // Las listas se guardan separadas por comas.
      params[clave] = Array.isArray(valor) ? valor.join(',') : String(valor);
    }

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      replaceUrl: opciones?.replaceUrl ?? true,
      queryParamsHandling: ''
    });

    this.filtros.set(this.leerDeUrl());
  }

  /** Limpia la query string y vuelve al estado sin filtros. */
  limpiar(): void {
    this.escribir({});
  }

  private leerDeUrl(): Partial<FiltroPropuestas> {
    const params = this.route.snapshot.queryParamMap;
    const filtros: Partial<FiltroPropuestas> = {};

    const texto = (clave: string): string | undefined => {
      const valor = params.get(clave);
      return valor && valor.trim() ? valor.trim() : undefined;
    };

    const numerico = (clave: string): number | undefined => {
      const valor = texto(clave);
      if (!valor) return undefined;

      const numero = Number(valor);
      return Number.isFinite(numero) ? numero : undefined;
    };

    const logico = (clave: string): boolean | undefined => {
      const valor = texto(clave);
      if (valor === 'true') return true;
      if (valor === 'false') return false;
      return undefined;
    };

    // Los filtros de catalogo admiten varias opciones: viajan separadas por comas.
    const lista = (clave: string): string[] | undefined => {
      const valor = texto(clave);
      if (!valor) return undefined;

      const items = valor
        .split(',')
        .map(item => item.trim())
        .filter(item => item.length > 0);

      return items.length ? items : undefined;
    };

    // Las listas numericas viajan separadas por comas.
    const listaNumerica = (clave: string): number[] | undefined => {
      const valor = texto(clave);
      if (!valor) return undefined;

      const numeros = valor
        .split(',')
        .map(item => Number(item.trim()))
        .filter(item => Number.isFinite(item));

      return numeros.length ? numeros : undefined;
    };

    const alcance = texto('alcance');
    if (alcance === 'mio' || alcance === 'equipo' || alcance === 'backlog') {
      filtros.alcance = alcance;
    }

    filtros.estado = lista('estado');
    filtros.busqueda = texto('busqueda');
    filtros.caminoDecidido = lista('caminoDecidido');
    filtros.caminoSugerido = lista('caminoSugerido');
    filtros.criticidad = texto('criticidad');
    filtros.proceso = lista('proceso');
    filtros.area = texto('area');
    filtros.subarea = texto('subarea');
    filtros.desde = texto('desde');
    filtros.hasta = texto('hasta');

    const orden = texto('orden');
    if (orden === 'fecha' || orden === 'horas' || orden === 'criticidad') {
      filtros.orden = orden;
    }

    filtros.grupoDuplicadoIds = listaNumerica('grupoDuplicadoIds');
    filtros.responsables = texto('responsables')?.split(',').map(item => item.trim()).filter(item => item.length > 0);
    filtros.olaId = numerico('olaId');
    filtros.horasMesMin = numerico('horasMesMin');
    filtros.horasMesMax = numerico('horasMesMax');
    filtros.requiereAprobacion = logico('requiereAprobacion');

    return filtros;
  }
}
