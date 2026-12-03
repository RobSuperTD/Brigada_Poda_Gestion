import { Injectable, signal } from '@angular/core';

import { FiltroPropuestas } from '../models/propuesta.model';

/** Filtro guardado por el usuario, con un nombre para reconocerlo. */
export interface FiltroGuardado {
  id: string;
  nombre: string;
  alcance: 'mio' | 'equipo' | 'backlog';
  filtros: Partial<FiltroPropuestas>;
  creadoEn: string;
}

/**
 * Filtros guardados del backlog: el Comité puede guardar un corte de trabajo con nombre
 * ("Pendientes de alta criticidad") y recuperarlo sin volver a elegir los filtros.
 * Se guardan en `localStorage`, en el navegador del usuario.
 */
@Injectable({ providedIn: 'root' })
export class FiltrosGuardadosService {
  private static readonly CLAVE = 'brigada-filtros-guardados';

  private readonly _guardados = signal<FiltroGuardado[]>(this.leer());

  /** Filtros guardados del usuario. */
  readonly guardados = this._guardados.asReadonly();

  /** Guarda un filtro con nombre y devuelve el registro creado. */
  guardar(nombre: string, alcance: FiltroGuardado['alcance'], filtros: Partial<FiltroPropuestas>): FiltroGuardado {
    const limpio = nombre.trim();
    if (!limpio) {
      throw new Error('El nombre del filtro no puede estar vacío.');
    }

    const registro: FiltroGuardado = {
      id: this.generarId(),
      nombre: limpio,
      alcance,
      filtros: this.normalizar(filtros),
      creadoEn: new Date().toISOString()
    };

    this._guardados.update(actuales => [...actuales, registro]);
    this.persistir();

    return registro;
  }

  /** Elimina un filtro guardado por su identificador. */
  eliminar(id: string): void {
    this._guardados.update(actuales => actuales.filter(filtro => filtro.id !== id));
    this.persistir();
  }

  /** Renombra un filtro guardado. */
  renombrar(id: string, nombre: string): void {
    const limpio = nombre.trim();
    if (!limpio) {
      return;
    }

    this._guardados.update(actuales =>
      actuales.map(filtro => (filtro.id === id ? { ...filtro, nombre: limpio } : filtro)));
    this.persistir();
  }

  /** Filtros guardados de un alcance concreto. */
  porAlcance(alcance: FiltroGuardado['alcance']): FiltroGuardado[] {
    return this._guardados().filter(filtro => filtro.alcance === alcance);
  }

  private normalizar(filtros: Partial<FiltroPropuestas>): Partial<FiltroPropuestas> {
    // Se descartan los valores vacios para no guardar ruido en el almacenamiento.
    const resultado: Partial<FiltroPropuestas> = {};

    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor === null || valor === undefined || valor === '') {
        continue;
      }

      (resultado as Record<string, unknown>)[clave] = valor;
    }

    return resultado;
  }

  private generarId(): string {
    return `filtro-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private leer(): FiltroGuardado[] {
    try {
      const crudo = localStorage.getItem(FiltrosGuardadosService.CLAVE);
      if (!crudo) {
        return [];
      }

      const datos = JSON.parse(crudo) as FiltroGuardado[];
      return Array.isArray(datos) ? datos : [];
    } catch {
      return [];
    }
  }

  private persistir(): void {
    try {
      localStorage.setItem(FiltrosGuardadosService.CLAVE, JSON.stringify(this._guardados()));
    } catch {
      // Sin almacenamiento disponible: los filtros solo viven en memoria.
    }
  }
}
