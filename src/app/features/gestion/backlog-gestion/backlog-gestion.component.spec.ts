import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PropuestaGestion } from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { PerfilService, PERMISO_GESTIONAR } from '../../../core/services/perfil.service';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { BacklogGestionComponent } from './backlog-gestion.component';

const fila = (id: number): PropuestaGestion => ({
  id, actividad: `Actividad ${id}`, estado: 'nueva', horasMes: 1, horasAno: 12, datosIncompletos: false,
  confirmacionPendiente: false, liderNoDisponible: false
});

describe('BacklogGestionComponent · selección de filas', () => {
  let fixture: ComponentFixture<BacklogGestionComponent>;

  const casillas = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]'));

  /** Un clic real sobre la casilla (alterna su estado y dispara `click`), con o sin Shift. */
  const clic = (indice: number, shift = false) => {
    casillas()[indice].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: shift }));
    fixture.detectChanges();
  };

  const marcadas = () => casillas().map((c, i) => (c.checked ? i : -1)).filter(i => i >= 0);

  beforeEach(async () => {
    const gestion = jasmine.createSpyObj<GestionService>('GestionService', ['listar', 'resumen', 'opcionesFiltro', 'refrescar']);
    gestion.listar.and.returnValue(of({ items: [1, 2, 3, 4, 5, 6].map(fila), total: 6, page: 1, pageSize: 15 }));
    gestion.resumen.and.returnValue(of({ total: 6, porEstado: { en_seguimiento: 2 }, conDecisionFinal: 0, pendientesDeLider: 0, confirmacionPendiente: 0, conProyecto: 0, horasMesTotal: 0, horasAnoTotal: 0 }));
    gestion.opcionesFiltro.and.returnValue(of({ lideres: [] }));

    await TestBed.configureTestingModule({
      imports: [BacklogGestionComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: GestionService, useValue: gestion },
        { provide: ProyectoService, useValue: { listar: () => of({ items: [] }) } },
        { provide: PersonaService, useValue: { miembrosBrigada: () => of({ items: [] }) } }
      ]
    }).compileComponents();

    TestBed.inject(PerfilService).perfil.set({
      documento: '99', nombre: 'Brigada', esMiembroComite: true, esJefeInmediato: false, cantidadColaboradores: 0, permisos: [PERMISO_GESTIONAR]
    } as never);

    fixture = TestBed.createComponent(BacklogGestionComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('un clic marca y desmarca una fila', () => {
    clic(1);
    expect(marcadas()).toEqual([1]);

    clic(1);
    expect(marcadas()).toEqual([]);
  });

  it('con Shift selecciona todas las filas entre la última clicada y la actual', () => {
    clic(1);
    clic(4, true);

    expect(marcadas()).toEqual([1, 2, 3, 4]);
  });

  it('con Shift funciona también hacia arriba y conserva lo que ya estaba marcado', () => {
    clic(0);
    clic(4);
    clic(2, true);                                   // ancla en la 4, hasta la 2

    expect(marcadas()).toEqual([0, 2, 3, 4]);
  });

  it('con Shift sobre una casilla que se desmarca, deselecciona el rango', () => {
    clic(0);
    clic(5, true);                                   // 0..5 marcadas
    expect(marcadas()).toEqual([0, 1, 2, 3, 4, 5]);

    clic(3);                                         // desmarca la 3 (ancla)
    clic(1, true);                                   // desmarca 1..3

    expect(marcadas()).toEqual([0, 4, 5]);
  });

  it('con Shift y sin una fila previa clicada se comporta como un clic normal', () => {
    clic(3, true);

    expect(marcadas()).toEqual([3]);
  });

  it('la tarjeta de estadísticas «En seguimiento» cuenta las propuestas de ese estado', () => {
    const tarjetas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.tarjeta-estadistica'));
    const seguimiento = tarjetas.find(t => t.querySelector('.tarjeta-titulo')?.textContent?.includes('En seguimiento'));

    expect(seguimiento).toBeDefined();
    expect(seguimiento!.querySelector('.tarjeta-valor')?.textContent?.trim()).toBe('2');
  });
});
