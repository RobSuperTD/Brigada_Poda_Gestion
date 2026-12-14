import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { Funcionalidades } from '../models/gestion.model';
import { FuncionalidadesService } from '../services/funcionalidades.service';

/**
 * Restringe una ruta según las funcionalidades del backend (tanda 3 §1.1). Se declara en la ruta con
 * `data: { funcionalidad: 'olas' }` (debe estar encendida) o `data: { funcionalidadApagada: 'formularioPoda' }`
 * (debe estar apagada, para las pantallas del flujo nuevo). Si no se cumple, vuelve al inicio.
 */
export const funcionalidadGuard: CanActivateFn = route => {
  const funcionalidades = inject(FuncionalidadesService);
  const router = inject(Router);
  const encendida = route.data['funcionalidad'] as keyof Funcionalidades | undefined;
  const apagada = route.data['funcionalidadApagada'] as keyof Funcionalidades | undefined;

  return funcionalidades.asegurar().pipe(
    map(flags => {
      const cumple = (!encendida || flags[encendida]) && (!apagada || !flags[apagada]);
      return cumple ? true : router.createUrlTree(['/']);
    })
  );
};
