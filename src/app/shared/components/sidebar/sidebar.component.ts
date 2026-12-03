import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { environment } from '../../../environments/environment';
import { PerfilService } from '../../../core/services/perfil.service';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';

interface ItemMenu {
  ruta: string;
  etiqueta: string;
  icono: string;
  soloComite?: boolean;
  soloJefe?: boolean;
}

/** Clave de localStorage para recordar el estado del menu lateral. */
const CLAVE_ESTADO = 'brigada-sidebar-expandido';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.contraido]': '!expandido()'
  }
})
export class SidebarComponent implements OnInit {
  private readonly perfilService = inject(PerfilService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly themeService = inject(ThemeService);

  protected readonly environment = environment;
  protected readonly menu = signal<ItemMenu[]>([]);

  /** Modo del tema activo (claro u oscuro). */
  protected readonly temaOscuro = this.themeService.isDark;

  /** Menu contraido por defecto: solo iconos. */
  protected readonly expandido = signal(false);

  protected readonly usuario = computed(() => {
    const perfil = this.perfilService.perfil();
    const nombre = perfil?.nombre ?? 'Usuario';
    const partes = nombre.split(' ').filter(Boolean);
    const iniciales = partes.length === 0
      ? 'US'
      : partes.length === 1
        ? partes[0].slice(0, 2).toUpperCase()
        : `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
    return { nombre, iniciales, rol: perfil?.cargo ?? '' };
  });

  constructor() {
    this.expandido.set(this.leerEstadoGuardado());
  }

  ngOnInit(): void {
    this.perfilService.cargar().subscribe({
      next: perfil => {
        const items: ItemMenu[] = [
          { ruta: '/propuesta/mias', etiqueta: 'Mis propuestas', icono: 'bi-clipboard-data' },
          { ruta: '/backlog', etiqueta: 'Backlog', icono: 'bi-kanban', soloComite: true },
          { ruta: '/olas', etiqueta: 'Olas', icono: 'bi-layers', soloComite: true },
          { ruta: '/aprobaciones', etiqueta: 'Aprobaciones', icono: 'bi-check2-square', soloJefe: true },
          { ruta: '/bi', etiqueta: 'Analítica (BI)', icono: 'bi-graph-up-arrow' }
        ];

        this.menu.set(items.filter(item => {
          if (item.soloComite) return perfil.esMiembroComite;
          if (item.soloJefe) return perfil.esJefeInmediato;
          return true;
        }));
      },
      error: () => this.menu.set([])
    });
  }

  /** Alterna entre menu contraido (solo iconos) y menu expandido. */
  protected alternar(): void {
    this.expandido.update(valor => !valor);
    this.guardarEstado(this.expandido());
  }

  private leerEstadoGuardado(): boolean {
    try {
      return localStorage.getItem(CLAVE_ESTADO) === '1';
    } catch {
      return false;
    }
  }

  private guardarEstado(expandido: boolean): void {
    try {
      localStorage.setItem(CLAVE_ESTADO, expandido ? '1' : '0');
    } catch {
      // Sin persistencia disponible: el estado solo vive en memoria.
    }
  }

  protected cerrarSesion(): void {
    this.authService.cerrarSesion(true);
    this.router.navigate([environment.auth.loginRoute]);
  }

  /** Alterna entre el tema claro y el oscuro. */
  protected alternarTema(): void {
    this.themeService.toggle();
  }

  /** Imprime la pantalla actual (la hoja de estilos oculta la navegacion al imprimir). */
  protected imprimir(): void {
    window.print();
  }
}
