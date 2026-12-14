import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, Type, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { FuncionalidadesService } from '../services/funcionalidades.service';

type Cargador = () => Promise<Type<unknown>>;

/** Pantalla del flujo nuevo y la heredada que comparten una ruta. */
export interface ModosDeRuta {
  nuevo: Cargador;
  heredado: Cargador;
}

/**
 * Misma ruta, dos pantallas: con `FormularioPoda` encendido sigue la heredada (el formulario vive en la app); con el
 * flag apagado (por defecto) entra la del flujo nuevo, que lee las propuestas de Snowflake. Se declara con
 * `data: { modos: { nuevo, heredado } }`. Se decide en pantalla porque el router no ofrece un contexto de
 * inyección al cargar componentes, y las funcionalidades solo se pueden pedir con sesión iniciada.
 */
@Component({
  selector: 'app-por-modo',
  imports: [NgComponentOutlet],
  template: `@if (componente(); as c) { <ng-container *ngComponentOutlet="c" /> }`,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PorModoComponent implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly funcionalidades = inject(FuncionalidadesService);

  protected readonly componente = signal<Type<unknown> | null>(null);

  ngOnInit(): void {
    const modos = this.ruta.snapshot.data['modos'] as ModosDeRuta;
    this.funcionalidades.asegurar().subscribe(async flags => {
      this.componente.set(await (flags.formularioPoda ? modos.heredado() : modos.nuevo()));
    });
  }
}
