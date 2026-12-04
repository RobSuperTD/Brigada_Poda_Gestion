import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { environment } from '../../../environments/environment';
import { PerfilService } from '../../../core/services/perfil.service';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { RolUsuarioFake, UsuariosFakeService } from '../../../core/services/usuarios-fake.service';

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
  imports: [FormsModule, RouterLink, RouterLinkActive],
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
  private readonly usuariosFakeService = inject(UsuariosFakeService);

  protected readonly environment = environment;

  /** Documento del usuario con la sesión iniciada (para el selector de actor). */
  protected readonly documentoActual = computed(() => this.perfilService.perfil()?.documento ?? '');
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

  /** Usuarios simulados disponibles (solo en modo fake). */
  protected readonly usuariosFake = this.usuariosFakeService.usuarios;

  /** Indica si el backend tiene el proveedor de autenticación fake activo. */
  protected readonly fakeHabilitado = this.usuariosFakeService.habilitado;

  /** Cambia el actor con el que se prueba la aplicacion. */
  protected cambiarUsuario(documento: string): void {
    if (!documento) {
      return;
    }

    this.authService.setDocumentoFake(documento);

    // El parametro `?documento=` de la URL tiene prioridad sobre la eleccion: se quita
    // para que el actor elegido en el selector sea el que se use.
    const url = new URL(window.location.href);
    if (url.searchParams.has('documento')) {
      url.searchParams.delete('documento');
      window.history.replaceState({}, '', url.toString());
    }

    window.location.reload();
  }

  ngOnInit(): void {
    // En desarrollo se listan los usuarios simulados para cambiar de actor.
    if (environment.auth.fake) {
      this.usuariosFakeService.cargar().subscribe({ error: () => undefined });
    }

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

  /** Texto que acompaña al nombre del usuario simulado según su rol. */
  protected etiquetaRol(rol: RolUsuarioFake): string {
    switch (rol) {
      case 'JEFE_COMITE':
        return ' (jefe + comité)';
      case 'COMITE':
        return ' (comité)';
      case 'JEFE':
        return ' (jefe)';
      default:
        return '';
    }
  }

  /** Alterna entre el tema claro y el oscuro. */
  protected alternarTema(): void {
    this.themeService.toggle();
  }
}
