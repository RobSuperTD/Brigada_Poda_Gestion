import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';

import { PerfilService } from '../../core/services/perfil.service';

/**
 * Redirige a la pagina inicial segun el rol del usuario:
 * - Miembros del Comite de Poda -> backlog global.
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
      next: perfil =>
        this.router.navigate([perfil.esMiembroComite ? '/backlog' : '/propuesta/mias'], {
          replaceUrl: true
        }),
      error: () => this.router.navigate(['/propuesta/mias'], { replaceUrl: true })
    });
  }
}
