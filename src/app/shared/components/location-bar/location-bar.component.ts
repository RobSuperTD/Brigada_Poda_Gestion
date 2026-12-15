import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';

interface Miga {
  etiqueta: string;
  url: string;
}

@Component({
  selector: 'app-location-bar',
  imports: [RouterLink],
  templateUrl: './location-bar.component.html',
  styleUrl: './location-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocationBarComponent {
  private readonly router = inject(Router);

  readonly migas = signal<Miga[]>([]);

  constructor() {
    this.actualizarMigas(this.router.url);
    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe((event: NavigationEnd) => this.actualizarMigas(event.urlAfterRedirects));
  }

  /** Traduce la URL a una ruta de migas legible (donde estamos parados). */
  private actualizarMigas(url: string): void {
    const segmentos = url.split('?')[0].split('/').filter(Boolean);
    const migas: Miga[] = [];
    let acumulador = '';

    for (const segmento of segmentos) {
      acumulador += `/${segmento}`;
      const etiqueta = this.etiquetaDe(segmento);
      if (etiqueta) {
        migas.push({ etiqueta, url: acumulador });
      }
    }

    this.migas.set(migas);
  }

  private etiquetaDe(segmento: string): string | null {
    switch (segmento) {
      case 'propuesta':
        return 'Propuestas';
      case 'mias':
        return 'Mis propuestas';
      case 'nueva':
        return 'Nueva propuesta';
      case 'backlog':
        return 'Backlog';
      case 'olas':
        return 'Olas';
      case 'aprobaciones':
        return 'Aprobaciones';
      case 'bi':
        return 'Analítica';
      case 'gestionar-decisiones':
        return 'Gestionar decisiones';
      case 'calendario':
        return 'Calendario';
      case 'configuracion':
        return 'Configuración';
      case 'proyectos':
        return 'Proyectos';
      case 'login':
        return 'Iniciar sesión';
      default:
        return null;
    }
  }
}
