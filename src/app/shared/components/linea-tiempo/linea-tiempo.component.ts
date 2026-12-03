import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { EventoPropuesta } from '../../../core/models/propuesta.model';

@Component({
  selector: 'app-linea-tiempo',
  templateUrl: './linea-tiempo.component.html',
  styleUrl: './linea-tiempo.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LineaTiempoComponent {
  readonly eventos = input<EventoPropuesta[]>([]);

  /** Nombre legible del tipo de evento (lo entrega el catálogo `tipo_evento`). */
  titulo(evento: EventoPropuesta): string {
    return evento.tipoEventoLabel ?? evento.tipoEvento;
  }

  icono(evento: EventoPropuesta): string {
    switch (evento.tipoEvento) {
      case 'creacion':
        return 'bi-plus-circle';
      case 'accion_asignada':
        return 'bi-list-task';
      case 'edicion_colaborador':
        return 'bi-pencil-square';
      case 'cambio_estado':
        return 'bi-arrow-repeat';
      case 'solicitud_aprobacion':
        return 'bi-send-check';
      case 'aprobacion':
        return 'bi-check-circle';
      case 'rechazo':
        return 'bi-x-circle';
      case 'ejecucion':
        return 'bi-flag';
      case 'clasificacion':
        return 'bi-tags';
      case 'comentario':
        return 'bi-chat-left-text';
      default:
        return 'bi-dot';
    }
  }

  variante(evento: EventoPropuesta): string {
    switch (evento.tipoEvento) {
      case 'aprobacion':
      case 'ejecucion':
        return 'exito';
      case 'rechazo':
        return 'error';
      case 'accion_asignada':
      case 'solicitud_aprobacion':
        return 'aviso';
      default:
        return 'neutro';
    }
  }

  fecha(evento: EventoPropuesta): string {
    return new Date(evento.fecha).toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}
