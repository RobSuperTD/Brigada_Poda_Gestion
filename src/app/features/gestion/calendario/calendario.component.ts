import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import Swal from 'sweetalert2';

import { MiembroBrigada, Proyecto, Seguimiento } from '../../../core/models/gestion.model';
import { PerfilService } from '../../../core/services/perfil.service';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { SeguimientoService } from '../../../core/services/seguimiento.service';
import { extraerErrorApi } from '../../../core/utils/error-api.util';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { EstadoVacioComponent } from '../../../shared/components/estado-vacio/estado-vacio.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { SelectorPersonaComponent } from '../../../shared/components/selector-persona/selector-persona.component';

type Vista = 'mes' | 'semana' | 'lista';

interface Dia {
  fecha: Date;
  clave: string;
  delMes: boolean;
  esHoy: boolean;
}

/**
 * Calendario de seguimientos (tanda 3 §2.7, R-SEG-04): la brigada ve todos; un líder ve los de sus proyectos de
 * brigada. Vistas mes, semana y lista. Al hacer clic se abre la propuesta, o el seguimiento si es de un proyecto.
 */
@Component({
  selector: 'app-calendario',
  imports: [DatePipe, FormsModule, RouterLink, BadgeEstadoComponent, EstadoVacioComponent, LoaderComponent, SelectorPersonaComponent],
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
  private readonly proyectosApi = inject(ProyectoService);
  private readonly personas = inject(PersonaService);
  private readonly perfilService = inject(PerfilService);
  private readonly router = inject(Router);

  protected readonly vista = signal<Vista>('mes');
  protected readonly ancla = signal(new Date());
  protected readonly cargando = signal(true);

  /** Hay un cambio de estado o una programación en curso: se ve el loader y no se repite la acción. */
  protected readonly guardando = signal(false);
  protected readonly ocupado = computed(() => this.cargando() || this.guardando());
  protected readonly items = signal<Seguimiento[]>([]);
  protected readonly proyectos = signal<Proyecto[]>([]);
  protected readonly miembros = signal<MiembroBrigada[]>([]);

  protected readonly esBrigada = computed(() => this.perfilService.esBrigada());

  /** Proyectos sobre los que puede programar: todos los activos (brigada) o los de brigada que lidera. */
  protected readonly proyectosProgramables = computed(() => {
    const documento = this.perfilService.perfil()?.documento;
    return this.proyectos().filter(
      p => p.activo && (this.esBrigada() || (p.tipo === 'brigada' && p.documentoLider === documento))
    );
  });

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

  // Formulario de seguimiento de proyecto
  protected readonly modalSeguimiento = signal(false);
  protected segProyecto: number | null = null;
  protected segTitulo = '';
  protected segFecha = '';
  protected segDescripcion = '';
  protected segResponsable = '';

  ngOnInit(): void {
    const iniciar = () => {
      this.proyectosApi.listar().subscribe({ next: r => this.proyectos.set(r.items), error: () => this.proyectos.set([]) });
      if (this.esBrigada()) {
        this.personas.miembrosBrigada().subscribe({ next: r => this.miembros.set(r.items), error: () => this.miembros.set([]) });
      }
      this.cargar();
    };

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

  protected abrir(seguimiento: Seguimiento): void {
    if (seguimiento.idPropuesta) {
      void this.router.navigate(['/propuesta', seguimiento.idPropuesta]);
      return;
    }

    void Swal.fire({
      title: seguimiento.titulo,
      html: `<div class="text-start small">
        <p><strong>Proyecto:</strong> ${this.escapar(seguimiento.proyecto ?? '')}</p>
        <p><strong>Fecha:</strong> ${new Date(seguimiento.fechaProgramada).toLocaleString('es-CO')}</p>
        <p><strong>Responsable:</strong> ${this.escapar(seguimiento.nombreResponsable ?? seguimiento.documentoResponsable)}</p>
        ${seguimiento.descripcion ? `<p>${this.escapar(seguimiento.descripcion)}</p>` : ''}
        ${seguimiento.resultado ? `<p><em>Resultado: ${this.escapar(seguimiento.resultado)}</em></p>` : ''}
      </div>`,
      showCancelButton: seguimiento.estado === 'programado',
      showDenyButton: seguimiento.estado === 'programado',
      confirmButtonText: seguimiento.estado === 'programado' ? 'Marcar realizado' : 'Cerrar',
      denyButtonText: 'Cancelar seguimiento',
      cancelButtonText: 'Volver'
    }).then(r => {
      if (seguimiento.estado !== 'programado') return;
      if (r.isConfirmed) this.cambiarEstado(seguimiento, 'realizado');
      else if (r.isDenied) this.cambiarEstado(seguimiento, 'cancelado');
    });
  }

  private cambiarEstado(seguimiento: Seguimiento, estado: 'realizado' | 'cancelado'): void {
    this.guardando.set(true);
    this.api.cambiarEstado(seguimiento.id, estado).pipe(finalize(() => this.guardando.set(false))).subscribe({
      next: () => this.cargar(),
      error: err => void Swal.fire({ icon: 'error', title: 'No se pudo actualizar', text: extraerErrorApi(err).mensaje })
    });
  }

  protected abrirModal(): void {
    this.segProyecto = null;
    this.segTitulo = this.segFecha = this.segDescripcion = this.segResponsable = '';
    this.modalSeguimiento.set(true);
  }

  protected cerrarModal(): void {
    if (this.guardando()) return;
    this.modalSeguimiento.set(false);
  }

  protected programar(): void {
    if (!this.segProyecto || !this.segTitulo.trim() || !this.segFecha) {
      void Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Elija el proyecto e indique el título y la fecha.' });
      return;
    }

    if (this.guardando()) return;

    this.guardando.set(true);
    this.api.crear({
      idProyecto: this.segProyecto,
      titulo: this.segTitulo.trim(),
      descripcion: this.segDescripcion.trim() || null,
      fechaProgramada: new Date(this.segFecha).toISOString(),
      documentoResponsable: this.segResponsable || null
    }).pipe(finalize(() => this.guardando.set(false))).subscribe({
      next: () => {
        this.segProyecto = null;
        this.segTitulo = this.segFecha = this.segDescripcion = this.segResponsable = '';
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

  private escapar(texto: string): string {
    return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
