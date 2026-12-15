import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';

import { forkJoin } from 'rxjs';

import { FuncionalidadesService } from '../../core/services/funcionalidades.service';
import { PerfilService } from '../../core/services/perfil.service';
import { LoaderComponent } from '../../shared/components/loader/loader.component';

/**
 * Redirige a la pagina inicial segun el rol del usuario y las funcionalidades:
 * - Miembros de la brigada -> backlog.
 * - Flujo nuevo (`FormularioPoda` apagado): el resto de colaboradores -> sus decisiones como lider.
 * - Modo heredado: jefes -> aprobaciones; el resto -> sus propuestas.
 */
@Component({
  selector: 'app-redirect',
  template: '<app-loader tamano="lg" texto="Cargando…" [centrado]="true" />',
  imports: [LoaderComponent],
  standalone: true
})
export class RedirectComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly perfilService = inject(PerfilService);
  private readonly funcionalidades = inject(FuncionalidadesService);

  ngOnInit(): void {
    forkJoin([this.perfilService.cargar(), this.funcionalidades.asegurar()]).subscribe({
      next: ([perfil, flags]) =>
        this.router.navigate([this.rutaInicial(perfil, flags.formularioPoda)], { replaceUrl: true }),
      error: () => this.router.navigate(['/gestionar-decisiones'], { replaceUrl: true })
    });
  }

  private rutaInicial(perfil: { esMiembroComite: boolean; esJefeInmediato: boolean }, modoHeredado: boolean): string {
    if (perfil.esMiembroComite) return '/backlog';
    if (!modoHeredado) return '/gestionar-decisiones';
    if (perfil.esJefeInmediato) return '/aprobaciones';
    return '/propuesta/mias';
  }
}
