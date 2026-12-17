import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, finalize, map, of, switchMap } from 'rxjs';
import Swal from 'sweetalert2';

import { PropuestaGestion, Seguimiento } from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { PerfilService } from '../../../core/services/perfil.service';
import { SeguimientoService } from '../../../core/services/seguimiento.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';

type Vista = 'mes' | 'semana' | 'lista';

interface Dia {
  fecha: Date;
  clave: string;
  delMes: boolean;
  esHoy: boolean;
}

/**
 * Calendario de seguimientos (tanda 4 §7, R-SEG): los seguimientos son siempre de una propuesta y solo la brigada los
 * gestiona. El líder ve, en solo lectura, los seguimientos de sus propuestas en los que está involucrado. Vistas mes,
 * semana y lista. Al hacer clic se abre la propuesta.
 */
@Component({
  selector: 'app-calendario',
  imports: [DatePipe, FormsModule, RouterLink, BadgeEstadoComponent, EstadoVacioComponent, LoaderComponent, ModalComponent],
  templateUrl: './calendario.component.html',
  styles: [
    `
      .calendario-tarjeta { max-width: 56rem; }
      .rejilla { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border-top: 1px solid var(--border-color); border-left: 1px solid var(--border-color); }
      .rejilla > div { border-right: 1px solid var(--border-color); border-bottom: 1px solid var(--border-color); min-height: 4.4rem; padding: 0.15rem 0.25rem; }
      .rejilla .encabezado { min-height: 0; text-align: center; font-size: 0.75rem; font-weight: 600; background: var(--bg-secondary); }
      .rejilla .fuera { background: var(--bg-secondary); color: var(--text-muted); }
      .rejilla .hoy .numero { background: var(--primary-600); color: #fff; border-radius: 50%; padding: 0 0.4rem; }
      .numero { font-size: 0.7rem; font-weight: 600; }
      .evento { display: block; width: 100%; text-align: left; border: 0; border-radius: 4px; padding: 1px 4px; margin-top: 2px; font-size: 0.68rem; line-height: 1.25; background: var(--info-light); color: var(--info-dark); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .evento.realizado { background: var(--success-light); color: var(--success-dark); }
      .evento.cancelado { background: var(--bg-tertiary); color: var(--gray-600); text-decoration: line-through; }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CalendarioComponent implements OnInit {
  private readonly api = inject(SeguimientoService);
  private readonly gestion = inject(GestionService);
  private readonly perfilService = inject(PerfilService);
  private readonly router = inject(Router);

  protected readonly vista = signal<Vista>('mes');
  protected readonly ancla = signal(new Date());
  protected readonly cargando = signal(true);

  /** Hay un cambio de estado o una programación en curso: se ve el loader y no se repite la acción. */
  protected readonly guardando = signal(false);
  protected readonly ocupado = computed(() => this.cargando() || this.guardando());
  protected readonly items = signal<Seguimiento[]>([]);

  protected readonly esBrigada = computed(() => this.perfilService.esBrigada());

  protected readonly diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  /** Días que dibuja la vista actual (mes con sus semanas completas, o la semana). */
  protected readonly dias = computed<Dia[]>(() => {
    const ancla = this.ancla();
    const hoy = this.clave(new Date());
    if (this.vista() === 'semana') {
      const lunes = this.lunesDe(ancla);
      return Array.from({ length: 7 }, (_, i) => this.dia(this.sumarDias(lunes, i), ancla, hoy, true));
    }

    const primero = new Date(ancla.getFullYear(), ancla.getMonth(), 1);
    const ultimo = new Date(ancla.getFullYear(), ancla.getMonth() + 1, 0);
    const inicio = this.lunesDe(primero);
    const total = Math.ceil((this.diferenciaDias(inicio, ultimo) + 1) / 7) * 7;
    return Array.from({ length: total }, (_, i) => this.dia(this.sumarDias(inicio, i), ancla, hoy, false));
  });

  protected readonly titulo = computed(() => {
    const ancla = this.ancla();
    if (this.vista() === 'semana') {
      const dias = this.dias();
      return `${dias[0].fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} – ${dias[6].fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    }
    return ancla.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
  });

  protected readonly porDia = computed(() => {
    const mapa = new Map<string, Seguimiento[]>();
    for (const s of this.items()) {
      const k = this.clave(new Date(s.fechaProgramada));
      mapa.set(k, [...(mapa.get(k) ?? []), s]);
    }
    return mapa;
  });

  // ---------------------------------------------------------------- modal de programación (solo brigada)

  protected readonly modalSeguimiento = signal(false);

  /** El texto que se busca: por ID de Forms o por actividad. */
  protected readonly busquedaPropuesta = signal('');
  /** Las propuestas que coinciden con la búsqueda. */
  protected readonly propuestasEncontradas = signal<PropuestaGestion[]>([]);
  protected readonly cargandoPropuestas = signal(false);
  /** La propuesta elegida: el seguimiento se programa sobre ella. */
  protected readonly propuestaElegida = signal<PropuestaGestion | null>(null);

  protected segTitulo = '';
  protected segFecha = '';
  protected segDescripcion = '';
  /** La casilla «Involucrar al líder» viene marcada por defecto (R-SEG-08). */
  protected segIncluyeLider = true;

  /** La búsqueda de propuestas, con espera breve para no consultar en cada tecla. */
  private readonly busqueda$ = new Subject<string>();

  constructor() {
    this.busqueda$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap(texto => {
          if (!texto.trim()) return of([] as PropuestaGestion[]);
          return this.gestion.listar({ alcance: 'backlog', busqueda: texto.trim(), pageSize: 10 }).pipe(
            map(r => r.items),
            catchError(() => of([] as PropuestaGestion[])),
            finalize(() => this.cargandoPropuestas.set(false))
          );
        })
      )
      .subscribe(items => this.propuestasEncontradas.set(items));
  }

  ngOnInit(): void {
    const iniciar = () => this.cargar();

    if (this.perfilService.perfil()) iniciar();
    else this.perfilService.cargar().subscribe({ next: iniciar, error: iniciar });
  }

  protected cargar(): void {
    this.cargando.set(true);
    const dias = this.vista() === 'lista' ? null : this.dias();
    const filtro = dias
      ? { desde: this.iso(dias[0].fecha), hasta: this.iso(this.sumarDias(dias[dias.length - 1].fecha, 1)) }
      : { desde: this.iso(new Date(this.ancla().getFullYear(), this.ancla().getMonth(), 1)), hasta: this.iso(new Date(this.ancla().getFullYear(), this.ancla().getMonth() + 2, 1)) };

    this.api.listar(filtro).subscribe({
      next: r => {
        this.items.set(r.items);
        this.cargando.set(false);
      },
      error: err => {
        this.items.set([]);
        this.cargando.set(false);
        void Swal.fire({ icon: 'error', title: 'No se pudo cargar el calendario', text: extraerErrorApi(err).mensaje });
      }
    });
  }

  protected cambiarVista(vista: Vista): void {
    this.vista.set(vista);
    this.cargar();
  }

  protected mover(pasos: number): void {
    const a = this.ancla();
    this.ancla.set(this.vista() === 'semana'
      ? this.sumarDias(a, 7 * pasos)
      : new Date(a.getFullYear(), a.getMonth() + pasos, 1));
    this.cargar();
  }

  protected hoy(): void {
    this.ancla.set(new Date());
    this.cargar();
  }

  protected delDia(dia: Dia): Seguimiento[] {
    return this.porDia().get(dia.clave) ?? [];
  }

  /** Al hacer clic en un seguimiento se abre la propuesta. */
  protected abrir(seguimiento: Seguimiento): void {
    if (seguimiento.idPropuesta) {
      void this.router.navigate(['/propuesta', seguimiento.idPropuesta]);
    }
  }

  // ---------------------------------------------------------------- modal de programación

  protected abrirModal(): void {
    this.segTitulo = this.segFecha = this.segDescripcion = '';
    this.segIncluyeLider = true;
    this.busquedaPropuesta.set('');
    this.propuestasEncontradas.set([]);
    this.propuestaElegida.set(null);
    this.modalSeguimiento.set(true);
  }

  protected cerrarModal(): void {
    if (this.guardando()) return;
    this.modalSeguimiento.set(false);
  }

  /** Busca por ID de Forms o por actividad. */
  protected buscarPropuesta(texto: string): void {
    this.busquedaPropuesta.set(texto);
    if (texto.trim()) this.cargandoPropuestas.set(true);
    this.busqueda$.next(texto);
  }

  protected elegirPropuesta(propuesta: PropuestaGestion): void {
    this.propuestaElegida.set(propuesta);
  }

  protected cambiarPropuesta(): void {
    this.propuestaElegida.set(null);
    this.busquedaPropuesta.set('');
    this.propuestasEncontradas.set([]);
  }

  protected programar(): void {
    const propuesta = this.propuestaElegida();
    if (!propuesta || !this.segTitulo.trim() || !this.segFecha) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Elija la propuesta e indique el título y la fecha.' });
      return;
    }

    const fecha = new Date(this.segFecha);
    if (Number.isNaN(fecha.getTime())) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Indique una fecha y hora válidas.' });
      return;
    }

    if (this.guardando()) return;

    this.guardando.set(true);
    this.api
      .crear({
        idPropuesta: propuesta.id,
        titulo: this.segTitulo.trim(),
        descripcion: this.segDescripcion.trim() || null,
        fechaProgramada: fecha.toISOString(),
        incluyeLider: this.segIncluyeLider
      })
      .pipe(finalize(() => this.guardando.set(false)))
      .subscribe({
        next: () => {
          this.segTitulo = this.segFecha = this.segDescripcion = '';
          this.segIncluyeLider = true;
          this.modalSeguimiento.set(false);
          this.cargar();
        },
        error: err => void Swal.fire({ icon: 'error', title: 'No se pudo programar', text: extraerErrorApi(err).mensaje })
      });
  }

  // ---------------------------------------------------------------- fechas (hora local del navegador)

  private dia(fecha: Date, ancla: Date, hoy: string, semana: boolean): Dia {
    const clave = this.clave(fecha);
    return { fecha, clave, delMes: semana || fecha.getMonth() === ancla.getMonth(), esHoy: clave === hoy };
  }

  private clave(fecha: Date): string {
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  }

  private lunesDe(fecha: Date): Date {
    const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }

  private sumarDias(fecha: Date, dias: number): Date {
    const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
    d.setDate(d.getDate() + dias);
    return d;
  }

  private diferenciaDias(a: Date, b: Date): number {
    return Math.round((b.getTime() - a.getTime()) / 86_400_000);
  }

  /** Instante UTC del inicio del día local, para filtrar en el backend. */
  private iso(fecha: Date): string {
    return fecha.toISOString();
  }
}
