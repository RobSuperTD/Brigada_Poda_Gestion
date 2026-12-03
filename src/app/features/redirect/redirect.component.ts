import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';

import { PerfilService } from '../../core/services/perfil.service';

/**
 * Redirige a la pagina inicial segun el rol del usuario:
 * - Miembros del Comite de Poda -> backlog global.
 * - Jefes inmediatos -> aprobaciones de su equipo.
 * - Resto de colaboradores -> sus propuestas.
 */
@Component({
  selector: 'app-redirect',
  template: '',
  standalone: true
})
export class RedirectComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly perfilService = inject(PerfilService);

  ngOnInit(): void {
    this.perfilService.cargar().subscribe({
      next: perfil => this.router.navigate([this.rutaInicial(perfil)], { replaceUrl: true }),
      error: () => this.router.navigate(['/propuesta/mias'], { replaceUrl: true })
    });
  }

  private rutaInicial(perfil: { esMiembroComite: boolean; esJefeInmediato: boolean }): string {
    if (perfil.esMiembroComite) return '/backlog';
    if (perfil.esJefeInmediato) return '/aprobaciones';
    return '/propuesta/mias';
  }
}
