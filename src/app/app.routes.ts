import { Routes } from '@angular/router';

import { authGuard } from './core/guards/auth.guard';
import { rolGuard } from './core/guards/rol.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./features/redirect/redirect.component').then(m => m.RedirectComponent)
  },
  {
    path: 'propuesta/nueva',
    loadComponent: () =>
      import('./features/propuesta/nueva/nueva-propuesta.component').then(m => m.NuevaPropuestaComponent),
    canActivate: [authGuard]
  },
  {
    path: 'propuesta/mias',
    loadComponent: () =>
      import('./features/propuesta/mis-propuestas/mis-propuestas.component').then(m => m.MisPropuestasComponent),
    canActivate: [authGuard]
  },
  {
    path: 'propuesta/:id',
    loadComponent: () =>
      import('./features/propuesta/detalle/detalle-propuesta.component').then(m => m.DetallePropuestaComponent),
    canActivate: [authGuard]
  },
  {
    path: 'backlog',
    loadComponent: () => import('./features/backlog/backlog.component').then(m => m.BacklogComponent),
    canActivate: [authGuard, rolGuard],
    data: { rol: 'comite' }
  },
  {
    path: 'olas',
    loadComponent: () => import('./features/olas/olas.component').then(m => m.OlasComponent),
    canActivate: [authGuard, rolGuard],
    data: { rol: 'comite' }
  },
  {
    path: 'aprobaciones',
    loadComponent: () =>
      import('./features/aprobaciones/aprobaciones.component').then(m => m.AprobacionesComponent),
    canActivate: [authGuard, rolGuard],
    data: { rol: 'jefe' }
  },
  {
    path: 'bi',
    loadComponent: () => import('./features/bi/bi.component').then(m => m.BiComponent),
    canActivate: [authGuard]
  },
  { path: '**', redirectTo: 'propuesta/mias' }
];
