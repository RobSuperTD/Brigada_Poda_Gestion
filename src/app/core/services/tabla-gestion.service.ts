import { Injectable, WritableSignal, signal } from '@angular/core';

import { FiltroGestion } from '../models/gestion.model';
import { CampoAgrupacionGestion } from '../utils/agrupacion-gestion.util';

/**
 * Estado de las tablas del flujo nuevo (backlog de la brigada y «Gestionar decisiones»): filtros por columna (los de
 * catálogo aceptan varias opciones), orden, búsqueda, agrupación y rangos. Es el equivalente de
 * `TablaPropuestasService` del flujo anterior; cada pantalla lo provee para tener su propio estado.
 */
@Injectable()
export class TablaGestionService {
  readonly estadosSel = signal<string[]>([]);
  readonly decisionUsuarioSel = signal<string[]>([]);
  readonly decisionBrigadaSel = signal<string[]>([]);
  readonly decisionLiderSel = signal<string[]>([]);
  readonly decisionFinalSel = signal<string[]>([]);
  readonly lideresSel = signal<string[]>([]);
  readonly responsablesSel = signal<string[]>([]);
  readonly proyectosSel = signal<number[]>([]);

  readonly horasMesMin = signal<number | null>(null);
  readonly horasMesMax = signal<number | null>(null);
  readonly desde = signal('');
  readonly hasta = signal('');

  /** Deja solo las propuestas cuyo responsable es el usuario en sesión. */
  readonly soloMisResponsables = signal(false);

  readonly orden = signal<string>('fecha');
  readonly direccion = signal<'asc' | 'desc' | null>(null);
  readonly busqueda = signal('');
  /** Campo por el que se agrupan las filas (vacío = sin agrupar). */
  readonly agruparPor = signal<CampoAgrupacionGestion | ''>('');

  /** Aplica el orden elegido en el encabezado de una columna (sin dirección: vuelve al orden por fecha). */
  aplicarOrden(columna: string, direccion: 'asc' | 'desc' | null): void {
    if (direccion === null) {
      this.orden.set('fecha');
      this.direccion.set(null);
      return;
    }

    this.orden.set(columna);
    this.direccion.set(direccion);
  }

  /** Agrega o quita (si ya estaba) una opción del filtro de una columna; `null` quita todas. */
  aplicarFiltro(clave: string, valor: string | number | boolean | null): void {
    const texto = valor === null ? null : String(valor);
    switch (clave) {
      case 'estado': this.alternar(this.estadosSel, texto); break;
      case 'decisionUsuario': this.alternar(this.decisionUsuarioSel, texto); break;
      case 'decisionBrigada': this.alternar(this.decisionBrigadaSel, texto); break;
      case 'decisionLider': this.alternar(this.decisionLiderSel, texto); break;
      case 'decisionFinal': this.alternar(this.decisionFinalSel, texto); break;
      case 'lider': this.alternar(this.lideresSel, texto); break;
      case 'responsable': this.alternar(this.responsablesSel, texto); break;
      case 'proyecto': this.alternar(this.proyectosSel, texto === null ? null : Number(texto)); break;
      default: break;
    }
  }

  aplicarRangoHoras(rango: { min: number | null; max: number | null }): void {
    this.horasMesMin.set(rango.min);
    this.horasMesMax.set(rango.max);
  }

  aplicarRangoFechas(rango: { desde: string; hasta: string }): void {
    this.desde.set(rango.desde);
    this.hasta.set(rango.hasta);
  }

  limpiarTodo(): void {
    this.estadosSel.set([]);
    this.decisionUsuarioSel.set([]);
    this.decisionBrigadaSel.set([]);
    this.decisionLiderSel.set([]);
    this.decisionFinalSel.set([]);
    this.lideresSel.set([]);
    this.responsablesSel.set([]);
    this.proyectosSel.set([]);
    this.horasMesMin.set(null);
    this.horasMesMax.set(null);
    this.desde.set('');
    this.hasta.set('');
    this.soloMisResponsables.set(false);
    this.orden.set('fecha');
    this.direccion.set(null);
    this.agruparPor.set('');
    this.busqueda.set('');
  }

  /** Construye el filtro que viaja al backend (sirve igual para el listado y para el resumen). */
  construirFiltro(
    alcance: 'backlog' | 'lider',
    page: number,
    pageSize: number,
    miDocumento?: string | null
  ): FiltroGestion {
    const lista = <T>(valores: T[]): T[] | undefined => (valores.length ? valores : undefined);
    const responsables = this.soloMisResponsables() && miDocumento ? [miDocumento] : lista(this.responsablesSel());

    return {
      alcance,
      busqueda: this.busqueda() || undefined,
      estado: lista(this.estadosSel()),
      decisionUsuario: lista(this.decisionUsuarioSel()),
      decisionBrigada: lista(this.decisionBrigadaSel()),
      decisionLider: lista(this.decisionLiderSel()),
      decisionFinal: lista(this.decisionFinalSel()),
      lider: lista(this.lideresSel()),
      responsable: responsables,
      proyecto: lista(this.proyectosSel()),
      desde: this.desde() || undefined,
      hasta: this.hasta() || undefined,
      horasMesMin: this.horasMesMin() ?? undefined,
      horasMesMax: this.horasMesMax() ?? undefined,
      orden: this.orden(),
      direccion: this.direccion() ?? undefined,
      page,
      pageSize
    };
  }

  private alternar<T>(lista: WritableSignal<T[]>, valor: T | null): void {
    if (valor === null) {
      lista.set([]);
      return;
    }

    const actual = lista();
    lista.set(actual.includes(valor) ? actual.filter(item => item !== valor) : [...actual, valor]);
  }
}
