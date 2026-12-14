import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, of } from 'rxjs';

import { PerfilService } from '../services/perfil.service';

/**
 * Restringe una ruta por permiso de SuperIdentity (código), no por el nombre del rol:
 * `data: { permiso: 'GESTIONAR_PROPUESTAS_PODA_LIDER' }`. El backend vuelve a validar cada llamada.
 */
export const permisoGuard: CanActivateFn = route => {
  const perfilService = inject(PerfilService);
  const router = inject(Router);
  const permiso = route.data['permiso'] as string | undefined;

  const cumple = () => !permiso || perfilService.tienePermiso(permiso);
  const decidir = () => (cumple() ? true : router.createUrlTree(['/']));

  return perfilService.perfil() ? of(decidir()) : perfilService.cargar().pipe(map(() => decidir()));
};
