import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, of, switchMap } from 'rxjs';

import { PerfilService } from '../services/perfil.service';

/**
 * Guarda de vista por rol: restringe el acceso a una pantalla segun el rol del usuario.
 *
 * Se declara en la ruta con `data: { rol: 'comite' | 'jefe' }`:
 *  - `comite`: solo los miembros del Comite de Poda.
 *  - `jefe`: solo los jefes inmediatos.
 *
 * Si el usuario no cumple el rol, se redirige a su pagina de inicio por rol (la ruta raiz
 * resuelve segun el perfil), en lugar de mostrar una pantalla vacia.
 */
export const rolGuard: CanActivateFn = (route) => {
  const perfilService = inject(PerfilService);
  const router = inject(Router);

  const rol = route.data['rol'] as 'comite' | 'jefe' | undefined;

  if (!rol) {
    return true;
  }

  const cumple = (esMiembroComite: boolean, esJefeInmediato: boolean): boolean =>
    rol === 'comite' ? esMiembroComite : esJefeInmediato;

  const perfil = perfilService.perfil();

  if (perfil) {
    return cumple(perfil.esMiembroComite, perfil.esJefeInmediato)
      ? true
      : router.createUrlTree(['/']);
  }

  // El perfil aun no esta cargado: se solicita y se valida la respuesta.
  return perfilService.cargar().pipe(
    switchMap(cargado => {
      if (cumple(cargado.esMiembroComite, cargado.esJefeInmediato)) {
        return of(true);
      }

      return of(router.createUrlTree(['/']));
    }),
    map(resultado => resultado)
  );
};
