import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { DetallePropuesta } from '../../../core/models/propuesta.model';
import { PropuestaService } from '../../../core/services/propuesta.service';
import { BadgeEstadoComponent } from '../../../shared/components/badge-estado/badge-estado.component';
import { LineaTiempoComponent } from '../../../shared/components/linea-tiempo/linea-tiempo.component';

@Component({
  selector: 'app-detalle-propuesta',
  imports: [RouterLink, DatePipe, DecimalPipe, BadgeEstadoComponent, LineaTiempoComponent],
  templateUrl: './detalle-propuesta.component.html',
  styleUrl: './detalle-propuesta.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DetallePropuestaComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly propuestaService = inject(PropuestaService);

  readonly cargando = signal(true);
  readonly detalle = signal<DetallePropuesta | null>(null);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    if (!id) {
      this.error.set('La propuesta solicitada no es válida.');
      this.cargando.set(false);
      return;
    }

    this.propuestaService.obtener(id).subscribe({
      next: detalle => {
        this.detalle.set(detalle);
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No fue posible cargar la propuesta.');
        this.cargando.set(false);
      }
    });
  }
}
