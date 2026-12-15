import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { DetallePropuesta } from '../../../core/models/propuesta.model';
import { PerfilService } from '../../../core/services/perfil.service';
import { PropuestaService } from '../../../core/services/propuesta.service';
import { BadgeValorComponent } from '../../../shared/components/badge-valor/badge-valor.component';
import { LineaTiempoComponent } from '../../../shared/components/linea-tiempo/linea-tiempo.component';
import { OlaChipComponent } from '../../../shared/components/ola-chip/ola-chip.component';
import { PanelClasificacionComponent } from '../../../shared/components/panel-clasificacion/panel-clasificacion.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';

@Component({
  selector: 'app-detalle-propuesta',
  imports: [
    LoaderComponent,
    RouterLink,
    DatePipe,
    DecimalPipe,
    BadgeValorComponent,
    LineaTiempoComponent,
    OlaChipComponent,
    PanelClasificacionComponent
  ],
  templateUrl: './detalle-propuesta.component.html',
  styleUrl: './detalle-propuesta.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DetallePropuestaComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly propuestaService = inject(PropuestaService);
  private readonly perfilService = inject(PerfilService);

  readonly cargando = signal(true);
  readonly detalle = signal<DetallePropuesta | null>(null);
  readonly error = signal<string | null>(null);

  /** El Comité puede clasificar la propuesta desde el detalle. */
  readonly esComite = signal(false);
  readonly mostrarClasificacion = signal(false);

  async ngOnInit(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    if (!id) {
      this.error.set('La propuesta solicitada no es válida.');
      this.cargando.set(false);
      return;
    }

    this.perfilService.cargar().subscribe({
      next: perfil => this.esComite.set(perfil.esMiembroComite),
      error: () => this.esComite.set(false)
    });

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

  protected alternarClasificacion(): void {
    this.mostrarClasificacion.update(valor => !valor);
  }
}
