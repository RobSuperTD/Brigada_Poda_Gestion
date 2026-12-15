import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { environment } from '../../../environments/environment';
import { forkJoin } from 'rxjs';

import { FuncionalidadesService } from '../../../core/services/funcionalidades.service';
import { PerfilService } from '../../../core/services/perfil.service';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';

interface ItemMenu {
  ruta: string;
  etiqueta: string;
  icono: string;
  soloComite?: boolean;
  soloJefe?: boolean;
  /** Requiere el permiso 924 (líder). */
  soloLider?: boolean;
  /** Solo se muestra con esta funcionalidad encendida. */
  funcionalidad?: 'formularioPoda' | 'misPropuestas' | 'olas' | 'aprobacionJefe';
  /** Solo se muestra en el flujo nuevo (con `FormularioPoda` apagado). */
  soloFlujoNuevo?: boolean;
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
  private readonly funcionalidades = inject(FuncionalidadesService);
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
    forkJoin([this.perfilService.cargar(), this.funcionalidades.asegurar()]).subscribe({
      next: ([perfil, flags]) => {
        const items: ItemMenu[] = [
          { ruta: '/propuesta/mias', etiqueta: 'Mis propuestas', icono: 'bi-clipboard-data', funcionalidad: 'misPropuestas' },
          { ruta: '/backlog', etiqueta: 'Backlog', icono: 'bi-kanban', soloComite: true },
          { ruta: '/gestionar-decisiones', etiqueta: 'Gestionar decisiones', icono: 'bi-clipboard-check', soloLider: true, soloFlujoNuevo: true },
          { ruta: '/calendario', etiqueta: 'Calendario', icono: 'bi-calendar-event', soloLider: true, soloFlujoNuevo: true },
          { ruta: '/configuracion/proyectos', etiqueta: 'Proyectos', icono: 'bi-diagram-3', soloComite: true, soloFlujoNuevo: true },
          { ruta: '/olas', etiqueta: 'Olas', icono: 'bi-layers', soloComite: true, funcionalidad: 'olas' },
          { ruta: '/aprobaciones', etiqueta: 'Aprobaciones', icono: 'bi-check2-square', soloJefe: true, funcionalidad: 'aprobacionJefe' },
          { ruta: '/bi', etiqueta: 'Analítica (BI)', icono: 'bi-graph-up-arrow', funcionalidad: 'formularioPoda' }
        ];

        this.menu.set(items.filter(item => {
          if (item.funcionalidad && !flags[item.funcionalidad]) return false;
          if (item.soloFlujoNuevo && flags.formularioPoda) return false;
          if (item.soloLider && !this.perfilService.puedeLider()) return false;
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
    this.funcionalidades.reiniciar();
    this.authService.cerrarSesion(true);
    this.router.navigate([environment.auth.loginRoute]);
  }

  /** Alterna entre el tema claro y el oscuro. */
  protected alternarTema(): void {
    this.themeService.toggle();
  }
}
