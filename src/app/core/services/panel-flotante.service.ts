import { Injectable, NgZone, TemplateRef, ViewContainerRef, inject, signal } from '@angular/core';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/** Opciones de apertura de un panel flotante. */
export interface OpcionesPanelFlotante {
  /** Elemento al que se ancla el panel (normalmente el botón que lo abre). */
  origen: HTMLElement;

  /** Alineación horizontal respecto al origen. */
  alineacion?: 'inicio' | 'fin';

  /** Ancho fijo del panel en píxeles (si no se indica, el panel usa su propio ancho). */
  ancho?: number;
}

/**
 * Servicio de paneles flotantes (popovers) de la aplicación.
 *
 * <para>
 * Los paneles se montan en la capa de superposición del navegador (fuera del flujo de la
 * página), de modo que no los recortan los contenedores con `overflow: hidden` —por ejemplo
 * la tarjeta que envuelve la tabla— y siempre quedan por encima del contenido.
 * </para>
 *
 * <para>
 * Solo puede haber un panel abierto a la vez: al abrir uno se cierra el anterior. Así,
 * abrir el filtro de otra columna cierra el que estaba abierto.
 * </para>
 */
@Injectable({ providedIn: 'root' })
export class PanelFlotanteService {
  private readonly overlay = inject(Overlay);
  private readonly zona = inject(NgZone);

  /** Identificador del panel abierto (null si no hay ninguno). */
  private readonly _abiertoId = signal<string | null>(null);

  /** Identificador del panel abierto, expuesto como solo lectura. */
  readonly abiertoId = this._abiertoId.asReadonly();

  private referencia: OverlayRef | null = null;
  private origenActual: HTMLElement | null = null;

  /** Contador de paneles: da un identificador único a cada panel abierto. */
  private contador = 0;

  constructor() {
    // Al cambiar de pantalla el panel se cierra: su contenido ya no aplica.
    inject(Router)
      .events.pipe(filter(event => event instanceof NavigationEnd))
      .subscribe(() => this.cerrar());
  }

  /** Genera un identificador único de panel. */
  nuevoId(prefijo: string): string {
    this.contador += 1;
    return `${prefijo}-${this.contador}`;
  }

  /**
   * Cierra el panel abierto si el clic ocurrió fuera de él y fuera de su botón de origen.
   *
   * <para>
   * Se escucha en fase de captura y no se usa el `overlayOutsideClick` del CDK porque este
   * también se dispararía al pulsar el botón de origen, lo que abriría y cerraría el panel
   * en el mismo clic.
   * </para>
   */
  private readonly alPulsarFuera = (evento: PointerEvent): void => {
    const destino = evento.target as Node | null;
    if (!destino || !this.referencia) {
      return;
    }

    const dentroDelPanel = this.referencia.overlayElement.contains(destino);
    const dentroDelOrigen = this.origenActual?.contains(destino) ?? false;

    if (!dentroDelPanel && !dentroDelOrigen) {
      this.cerrar();
    }
  };

  /** Cierra el panel abierto con la tecla Escape. */
  private readonly alPulsarEscape = (evento: KeyboardEvent): void => {
    if (evento.key === 'Escape') {
      this.cerrar();
    }
  };

  /**
   * Abre un panel flotante con el contenido de una plantilla.
   *
   * @param id Identificador único del panel (para saber cuál está abierto).
   * @param plantilla Plantilla con el contenido del panel.
   * @param contexto Contexto de la plantilla (valores `let-...`).
   * @param opciones Anclaje y estilos del panel.
   * @param contenedor Contenedor de vistas donde se crea la plantilla.
   */
  abrir(
    id: string,
    plantilla: TemplateRef<unknown>,
    contexto: Record<string, unknown>,
    opciones: OpcionesPanelFlotante,
    contenedor: ViewContainerRef
  ): void {
    // Cierre mutuo: abrir un panel cierra el que estuviera abierto.
    this.cerrar();

    const posiciones = opciones.alineacion === 'fin'
      ? [
          { originX: 'end' as const, originY: 'bottom' as const, overlayX: 'end' as const, overlayY: 'top' as const },
          { originX: 'end' as const, originY: 'top' as const, overlayX: 'end' as const, overlayY: 'bottom' as const }
        ]
      : [
          { originX: 'start' as const, originY: 'bottom' as const, overlayX: 'start' as const, overlayY: 'top' as const },
          { originX: 'start' as const, originY: 'top' as const, overlayX: 'start' as const, overlayY: 'bottom' as const }
        ];

    const referencia = this.overlay.create({
      positionStrategy: this.overlay
        .position()
        .flexibleConnectedTo(opciones.origen)
        .withPositions(posiciones)
        .withFlexibleDimensions(false)
        .withPush(false),
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      panelClass: 'panel-flotante',
      hasBackdrop: false
    });

    referencia.attach(new TemplatePortal(plantilla, contenedor, contexto));

    if (opciones.ancho) {
      referencia.overlayElement.style.width = `${opciones.ancho}px`;
    }

    this.referencia = referencia;
    this.origenActual = opciones.origen;
    this._abiertoId.set(id);

    this.zona.runOutsideAngular(() => {
      document.addEventListener('pointerdown', this.alPulsarFuera, true);
      document.addEventListener('keydown', this.alPulsarEscape, true);
    });
  }

  /** Cierra el panel abierto. */
  cerrar(): void {
    document.removeEventListener('pointerdown', this.alPulsarFuera, true);
    document.removeEventListener('keydown', this.alPulsarEscape, true);

    this.referencia?.dispose();
    this.referencia = null;
    this.origenActual = null;
    this._abiertoId.set(null);
  }

  /** Indica si el panel con ese identificador es el que está abierto. */
  estaAbierto(id: string): boolean {
    return this._abiertoId() === id;
  }
}
