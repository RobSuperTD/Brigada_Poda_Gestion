import { Routes } from '@angular/router';

import { authGuard } from './core/guards/auth.guard';
import { funcionalidadGuard } from './core/guards/funcionalidad.guard';
import { permisoGuard } from './core/guards/permiso.guard';
import { rolGuard } from './core/guards/rol.guard';
import { PorModoComponent } from './core/routing/por-modo.component';
import { PERMISO_LIDER } from './core/services/perfil.service';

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
    canActivate: [authGuard, funcionalidadGuard],
    data: { funcionalidad: 'formularioPoda' }
  },
  {
    path: 'propuesta/mias',
    loadComponent: () =>
      import('./features/propuesta/mis-propuestas/mis-propuestas.component').then(m => m.MisPropuestasComponent),
    canActivate: [authGuard, funcionalidadGuard],
    data: { funcionalidad: 'misPropuestas' }
  },
  {
    path: 'propuesta/:id',
    component: PorModoComponent,
    data: {
      modos: {
        nuevo: () => import('./features/gestion/detalle-gestion/detalle-gestion.component').then(m => m.DetalleGestionComponent),
        heredado: () => import('./features/propuesta/detalle/detalle-propuesta.component').then(m => m.DetallePropuestaComponent)
      }
    },
    canActivate: [authGuard]
  },
  {
    path: 'backlog',
    component: PorModoComponent,
    canActivate: [authGuard, rolGuard],
    data: {
      rol: 'comite',
      modos: {
        nuevo: () => import('./features/gestion/backlog-gestion/backlog-gestion.component').then(m => m.BacklogGestionComponent),
        heredado: () => import('./features/backlog/backlog.component').then(m => m.BacklogComponent)
      }
    }
  },
  { path: 'mis-decisiones', redirectTo: 'gestionar-decisiones', pathMatch: 'full' },   // nombre anterior (marcadores guardados)
  {
    path: 'gestionar-decisiones',
    loadComponent: () =>
      import('./features/gestion/gestionar-decisiones/gestionar-decisiones.component').then(m => m.GestionarDecisionesComponent),
    canActivate: [authGuard, funcionalidadGuard, permisoGuard],
    data: { funcionalidadApagada: 'formularioPoda', permiso: PERMISO_LIDER }
  },
  {
    path: 'calendario',
    loadComponent: () => import('./features/gestion/calendario/calendario.component').then(m => m.CalendarioComponent),
    canActivate: [authGuard, funcionalidadGuard, permisoGuard],
    data: { funcionalidadApagada: 'formularioPoda', permiso: PERMISO_LIDER }
  },
  {
    path: 'configuracion/proyectos',
    loadComponent: () => import('./features/gestion/proyectos/proyectos.component').then(m => m.ProyectosComponent),
    canActivate: [authGuard, funcionalidadGuard, rolGuard],
    data: { funcionalidadApagada: 'formularioPoda', rol: 'comite' }
  },
  {
    path: 'olas',
    loadComponent: () => import('./features/olas/olas.component').then(m => m.OlasComponent),
    canActivate: [authGuard, funcionalidadGuard, rolGuard],
    data: { funcionalidad: 'olas', rol: 'comite' }
  },
  {
    path: 'aprobaciones',
    loadComponent: () =>
      import('./features/aprobaciones/aprobaciones.component').then(m => m.AprobacionesComponent),
    canActivate: [authGuard, funcionalidadGuard, rolGuard],
    data: { funcionalidad: 'aprobacionJefe', rol: 'jefe' }
  },
  {
    // La analítica del flujo nuevo está pendiente: la actual lee datos del modo heredado.
    path: 'bi',
    loadComponent: () => import('./features/bi/bi.component').then(m => m.BiComponent),
    canActivate: [authGuard, funcionalidadGuard],
    data: { funcionalidad: 'formularioPoda' }
  },
  { path: '**', redirectTo: '' }
];
