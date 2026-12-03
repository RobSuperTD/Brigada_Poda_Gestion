import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ChartConfiguration } from 'chart.js';

import { AnaliticaPropuestas, SerieAnalitica } from '../../core/models/analitica.model';
import { PropuestaService } from '../../core/services/propuesta.service';
import { PerfilService } from '../../core/services/perfil.service';
import { GraficaComponent, PALETA_BRIGADA, opcionesComunes } from '../../shared/components/grafica/grafica.component';
import { LoaderComponent } from '../../shared/components/loader/loader.component';
import { TarjetaEstadisticaComponent } from '../../shared/components/tarjeta-estadistica/tarjeta-estadistica.component';

/**
 * Alcance de la analítica. «backlog» es el modo global del Comité; «equipo» el modo de los
 * jefes inmediatos, que solo ven las propuestas de su equipo (anonimizadas).
 */
type AlcanceAnalitica = 'backlog' | 'equipo';

interface TarjetaKpi {
  titulo: string;
  valor: string;
  icono: string;
  variante: 'primary' | 'secondary' | 'success' | 'warning' | 'info';
}

/**
 * Analítica de la brigada (ÉPICA F): tarjetas y gráficas construidas sobre Chart.js con los
 * datos consolidados que entrega la API.
 */
@Component({
  selector: 'app-bi',
  imports: [GraficaComponent, LoaderComponent, TarjetaEstadisticaComponent],
  templateUrl: './bi.component.html',
  styleUrl: './bi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BiComponent implements OnInit {
  private readonly propuestaService = inject(PropuestaService);
  private readonly perfilService = inject(PerfilService);

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly analitica = signal<AnaliticaPropuestas | null>(null);

  /** Alcance activo de la analítica. */
  readonly alcance = signal<AlcanceAnalitica>('backlog');

  /** El modo Backlog Global solo está disponible para los miembros del Comité. */
  protected readonly esComite = signal(false);
  /** El modo de jefes (equipo) solo está disponible para los jefes inmediatos. */
  protected readonly esJefe = signal(false);

  /** Etiquetas de los estados, para las gráficas. */
  private readonly etiquetasEstado: Record<string, string> = {
    nueva: 'Nueva',
    revisada: 'Revisada',
    en_progreso: 'En progreso',
    ejecutada: 'Ejecutada',
    cerrada: 'Cerrada'
  };

  ngOnInit(): void {
    const perfil = this.perfilService.perfil();
    const esComite = perfil?.esMiembroComite ?? false;
    const esJefe = perfil?.esJefeInmediato ?? false;

    this.esComite.set(esComite);
    this.esJefe.set(esJefe);

    // Por defecto, el modo Backlog Global (para los miembros del Comité). Si el usuario solo
    // es jefe inmediato, se muestra su modo de equipo.
    this.alcance.set(esComite ? 'backlog' : 'equipo');

    this.cargar();
  }

  /** Cambia el alcance de la analítica. */
  protected cambiarAlcance(alcance: AlcanceAnalitica): void {
    this.alcance.set(alcance);
    this.cargar();
  }

  private cargar(): void {
    this.cargando.set(true);
    this.error.set(null);

    const filtro = { alcance: this.alcance() };

    this.propuestaService.analitica(filtro).subscribe({
      next: datos => {
        this.analitica.set(datos);
        this.cargando.set(false);
      },
      error: () => {
        this.analitica.set(null);
        this.cargando.set(false);
      }
    });
  }

  // ---------------------------------------------------------------- Tarjetas

  /** Tarjetas de indicadores del alcance activo. */
  protected readonly indicadores = computed<TarjetaKpi[]>(() => {
    const datos = this.analitica();

    if (!datos) {
      return [];
    }

    const porcentaje = (parte: number, total: number) => (total === 0 ? 0 : Math.round((parte * 100) / total));

    const ejecutadas = datos.porEstado
      .filter(item => item.etiqueta === 'ejecutada' || item.etiqueta === 'cerrada')
      .reduce((total, item) => total + item.valor, 0);

    return [
      {
        titulo: 'Propuestas',
        valor: String(datos.total),
        icono: 'bi-clipboard-data',
        variante: 'primary'
      },
      {
        titulo: 'Horas/mes',
        valor: datos.horasMesTotal.toLocaleString('es-CO'),
        icono: 'bi-clock-history',
        variante: 'info'
      },
      {
        titulo: 'Horas/año',
        valor: datos.horasAnoTotal.toLocaleString('es-CO'),
        icono: 'bi-calendar3',
        variante: 'secondary'
      },
      {
        titulo: '% Ejecutadas',
        valor: `${porcentaje(ejecutadas, datos.total)}%`,
        icono: 'bi-check2-circle',
        variante: 'success'
      },
      {
        titulo: 'Sin clasificar',
        valor: String(datos.sinClasificar),
        icono: 'bi-inbox',
        variante: 'warning'
      },
      {
        titulo: 'Por aprobar',
        valor: String(datos.requierenAprobacion),
        icono: 'bi-hourglass-split',
        variante: 'warning'
      },
      {
        titulo: 'Horas ahorro',
        valor: datos.horasMesAhorro.toLocaleString('es-CO'),
        icono: 'bi-piggy-bank',
        variante: 'success'
      },
      {
        titulo: 'Prom. hrs/propuesta',
        valor: datos.promedioHorasPropuesta.toLocaleString('es-CO'),
        icono: 'bi-speedometer2',
        variante: 'secondary'
      }
    ];
  });

  // ---------------------------------------------------------------- Gráficas

  /** Propuestas por estado (gráfica de torta). */
  protected readonly graficaEstado = computed<ChartConfiguration<'doughnut'>>(() => {
    const serie = this.analitica()?.porEstado ?? [];

    return {
      type: 'doughnut',
      data: {
        labels: serie.map(item => this.etiquetasEstado[item.etiqueta] ?? item.etiqueta),
        datasets: [
          {
            data: serie.map(item => item.valor),
            backgroundColor: PALETA_BRIGADA,
            borderWidth: 0
          }
        ]
      },
      options: {
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
        }
      } as ChartConfiguration<'doughnut'>['options']
    };
  });

  /** Camino sugerido frente a camino decidido (gráfica de barras agrupadas). */
  protected readonly graficaCaminos = computed<ChartConfiguration<'bar'>>(() => {
    const sugeridos = this.analitica()?.porCaminoSugerido ?? [];
    const decididos = this.analitica()?.porCaminoDecidido ?? [];
    const etiquetas = Array.from(new Set([...sugeridos, ...decididos].map(item => item.etiqueta)));

    return {
      type: 'bar',
      data: {
        labels: etiquetas,
        datasets: [
          {
            label: 'Sugerido',
            data: etiquetas.map(e => sugeridos.find(item => item.etiqueta === e)?.valor ?? 0),
            backgroundColor: PALETA_BRIGADA[2]
          },
          {
            label: 'Decidido',
            data: etiquetas.map(e => decididos.find(item => item.etiqueta === e)?.valor ?? 0),
            backgroundColor: PALETA_BRIGADA[1]
          }
        ]
      },
      options: opcionesComunes('Camino', 'Propuestas') as ChartConfiguration<'bar'>['options']
    };
  });

  /** Tendencia mensual de propuestas y horas (gráfica de líneas). */
  protected readonly graficaTendencia = computed<ChartConfiguration<'line'>>(() => {
    const tendencia = this.analitica()?.tendencia ?? [];

    return {
      type: 'line',
      data: {
        labels: tendencia.map(item => item.periodo),
        datasets: [
          {
            label: 'Propuestas',
            data: tendencia.map(item => item.propuestas),
            borderColor: PALETA_BRIGADA[0],
            backgroundColor: 'rgba(11, 37, 69, 0.12)',
            fill: true,
            tension: 0.3
          },
          {
            label: 'Horas/mes',
            data: tendencia.map(item => item.horasMes),
            borderColor: PALETA_BRIGADA[1],
            backgroundColor: 'rgba(255, 195, 0, 0.15)',
            fill: true,
            tension: 0.3,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, title: { display: true, text: 'Propuestas' } },
          y1: {
            beginAtZero: true,
            position: 'right',
            grid: { drawOnChartArea: false },
            title: { display: true, text: 'Horas/mes' }
          }
        }
      } as ChartConfiguration<'line'>['options']
    };
  });

  /** Horas al mes por proceso (gráfica de barras horizontales). */
  protected readonly graficaHorasProceso = computed<ChartConfiguration<'bar'>>(() => {
    const serie = this.analitica()?.horasPorProceso ?? [];

    return {
      type: 'bar',
      data: {
        labels: serie.map(item => item.etiqueta),
        datasets: [
          {
            label: 'Horas/mes',
            data: serie.map(item => item.valor),
            backgroundColor: PALETA_BRIGADA[0]
          }
        ]
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: { beginAtZero: true, title: { display: true, text: 'Horas/mes' } },
          y: { grid: { display: false } }
        }
      } as ChartConfiguration<'bar'>['options']
    };
  });

  /** Propuestas por criticidad (gráfica de torta). */
  protected readonly graficaCriticidad = computed<ChartConfiguration<'doughnut'>>(() => {
    const serie = this.analitica()?.porCriticidad ?? [];

    return {
      type: 'doughnut',
      data: {
        labels: serie.map(item => item.etiqueta),
        datasets: [
          {
            data: serie.map(item => item.valor),
            backgroundColor: [PALETA_BRIGADA[4], PALETA_BRIGADA[1], PALETA_BRIGADA[2]],
            borderWidth: 0
          }
        ]
      },
      options: {
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
        }
      } as ChartConfiguration<'doughnut'>['options']
    };
  });

  /** Propuestas por área del autor (gráfica de barras). */
  protected readonly graficaArea = computed<ChartConfiguration<'bar'>>(() => {
    const serie = this.analitica()?.porArea ?? [];

    return {
      type: 'bar',
      data: {
        labels: serie.map(item => item.etiqueta),
        datasets: [
          {
            label: 'Propuestas',
            data: serie.map(item => item.valor),
            backgroundColor: PALETA_BRIGADA[5]
          }
        ]
      },
      options: opcionesComunes('Área', 'Propuestas') as ChartConfiguration<'bar'>['options']
    };
  });

  /** Propuestas por ola (gráfica de barras). */
  protected readonly graficaOla = computed<ChartConfiguration<'bar'>>(() => {
    const serie = this.analitica()?.porOla ?? [];

    return {
      type: 'bar',
      data: {
        labels: serie.map(item => item.etiqueta),
        datasets: [
          {
            label: 'Propuestas',
            data: serie.map(item => item.valor),
            backgroundColor: PALETA_BRIGADA[3]
          }
        ]
      },
      options: opcionesComunes('Ola', 'Propuestas') as ChartConfiguration<'bar'>['options']
    };
  });

  /** Actividades más repetidas (gráfica de barras). */
  protected readonly graficaActividades = computed<ChartConfiguration<'bar'>>(() => {
    const serie = this.analitica()?.topActividades ?? [];

    return {
      type: 'bar',
      data: {
        labels: serie.map(item => this.actividadesResumidas(item)),
        datasets: [
          {
            label: 'Propuestas',
            data: serie.map(item => item.valor),
            backgroundColor: PALETA_BRIGADA[6]
          }
        ]
      },
      options: {
        indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, title: { display: true, text: 'Propuestas' } },
          y: { grid: { display: false } }
        }
      } as ChartConfiguration<'bar'>['options']
    };
  });

  /** Carga de trabajo por responsable del Comité (gráfica de barras). */
  protected readonly graficaCarga = computed<ChartConfiguration<'bar'>>(() => {
    const serie = this.analitica()?.cargaPorResponsable ?? [];

    return {
      type: 'bar',
      data: {
        labels: serie.map(item => item.responsable),
        datasets: [
          {
            label: 'Propuestas asignadas',
            data: serie.map(item => item.propuestas),
            backgroundColor: PALETA_BRIGADA[7]
          }
        ]
      },
      options: {
        indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, title: { display: true, text: 'Propuestas' } },
          y: { grid: { display: false } }
        }
      } as ChartConfiguration<'bar'>['options']
    };
  });

  /** Recorta las etiquetas largas de las actividades para que la gráfica se lea. */
  private actividadesResumidas(item: SerieAnalitica): string {
    return item.etiqueta.length > 28 ? `${item.etiqueta.slice(0, 28)}…` : item.etiqueta;
  }
}
