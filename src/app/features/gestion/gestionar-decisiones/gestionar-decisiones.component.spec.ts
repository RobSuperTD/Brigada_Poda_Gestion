import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PropuestaDetalleGestion, PropuestaGestion } from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { PerfilService } from '../../../core/services/perfil.service';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { GestionarDecisionesComponent } from './gestionar-decisiones.component';

function fila(cambios: Partial<PropuestaGestion> = {}): PropuestaGestion {
  return {
    id: 7,
    actividad: 'Conciliar manualmente los pagos de proveedores',
    estado: 'nueva',
    horasMes: 10,
    horasAno: 120,
    datosIncompletos: false,
    confirmacionPendiente: false,
    liderNoDisponible: false,
    decisionFinal: null,
    lider: { documento: '99', nombre: 'Yo Líder', cargo: 'JEFE', origen: 'jerarquia', confirmado: true },
    ...cambios
  };
}

describe('GestionarDecisionesComponent', () => {
  let fixture: ComponentFixture<GestionarDecisionesComponent>;
  let gestion: jasmine.SpyObj<GestionService>;

  const raiz = () => fixture.nativeElement as HTMLElement;
  const texto = (selector: string) => raiz().querySelector(selector)?.textContent ?? '';
  const boton = (nombre: string) => Array.from(raiz().querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.includes(nombre));
  const botonModal = (nombre: string) =>
    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find(b => b.textContent?.includes(nombre));

  function escribir(id: string, valor: string): void {
    const input = raiz().querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function elegirDecision(valor: string): void {
    raiz().querySelector<HTMLInputElement>(`#dl-${valor}`)!.click();
    fixture.detectChanges();
  }

  async function abrir(items: PropuestaGestion[]): Promise<void> {
    gestion = jasmine.createSpyObj<GestionService>('GestionService', ['listar', 'resumen', 'decisionLider', 'rechazarAsignacion']);
    gestion.listar.and.returnValue(of({ items, total: items.length, page: 1, pageSize: 15 }));
    gestion.resumen.and.returnValue(of({
      total: items.length,
      porEstado: { nueva: items.length, en_revision: 0, en_proceso: 0, en_seguimiento: 0, cerrada: 0 },
      conDecisionFinal: 0,
      pendientesDeLider: items.length,
      confirmacionPendiente: 0,
      conProyecto: 0,
      horasMesTotal: 0,
      horasAnoTotal: 0
    }));
    gestion.decisionLider.and.returnValue(of({} as unknown as PropuestaDetalleGestion));
    gestion.rechazarAsignacion.and.returnValue(of({ rechazada: true }));

    await TestBed.configureTestingModule({
      imports: [GestionarDecisionesComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: GestionService, useValue: gestion },
        { provide: ProyectoService, useValue: { listar: () => of({ items: [] }) } },
        { provide: PersonaService, useValue: {
            lideres: () => of({
              items: [
                { documento: '10', nombre: 'Lina Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true },
                { documento: '99', nombre: 'Yo Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true }
              ],
              total: 2
            })
          } }
      ]
    }).compileComponents();

    TestBed.inject(PerfilService).perfil.set({
      documento: '99', nombre: 'Yo Líder', esMiembroComite: false, esJefeInmediato: true, cantidadColaboradores: 0, permisos: []
    } as never);

    fixture = TestBed.createComponent(GestionarDecisionesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(c => (c.innerHTML = '')));

  it('la acción «Decidir» de la fila abre el modal del líder', async () => {
    await abrir([fila()]);

    const accion = raiz().querySelector<HTMLButtonElement>('button[aria-label="Decidir"]')!;
    expect(accion.disabled).toBeFalse();

    accion.click();
    fixture.detectChanges();

    expect(texto('.modal')).toContain('No menciones al autor de la propuesta');
    expect(texto('.modal')).toContain('Personas que hoy hacen esta actividad o dependen de ella.');
  });

  it('la decisión se registra con su justificación y su estimación de coste laboral', async () => {
    await abrir([fila()]);

    raiz().querySelector<HTMLButtonElement>('button[aria-label="Decidir"]')!.click();
    fixture.detectChanges();

    elegirDecision('eliminar');
    escribir('dl-justificacion', 'La actividad ya no aporta valor.');
    escribir('dl-personas', '3');
    escribir('dl-horas', '12.5');

    botonModal('Continuar')!.click();
    fixture.detectChanges();
    botonModal('Registrar decisión')!.click();
    fixture.detectChanges();

    expect(gestion.decisionLider).toHaveBeenCalledWith(7, {
      camino: 'eliminar',
      justificacion: 'La actividad ya no aporta valor.',
      cantidadPersonas: 3,
      horasMes: 12.5
    });
  });

  it('al rechazar la asignación se elige el nuevo líder y la justificación', async () => {
    await abrir([fila()]);

    raiz().querySelector<HTMLButtonElement>('button[aria-label="Decidir"]')!.click();
    fixture.detectChanges();

    elegirDecision('rechazar');
    escribir('dl-justificacion', 'Esta actividad no es de mi área.');
    fixture.detectChanges();

    const campoLider = raiz().querySelector<HTMLInputElement>('#dl-nuevo-lider')!;
    campoLider.click();
    fixture.detectChanges();
    (document.querySelectorAll('[role="option"]')[0] as HTMLElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    botonModal('Continuar')!.click();
    fixture.detectChanges();
    botonModal('Rechazar asignación')!.click();
    fixture.detectChanges();

    expect(gestion.rechazarAsignacion).toHaveBeenCalledWith(7, {
      justificacion: 'Esta actividad no es de mi área.',
      documentoNuevoLider: '10'
    });
  });

  it('con decisión final la acción «Decidir» queda deshabilitada', async () => {
    await abrir([fila({ decisionFinal: 'eliminar', estado: 'en_seguimiento' })]);

    expect(raiz().querySelector<HTMLButtonElement>('button[aria-label="Decidir"]')!.disabled).toBeTrue();
  });

  it('la tabla tiene las columnas de la estimación del líder, pero no las del impacto', async () => {
    await abrir([fila({ estimacionLider: { personas: 3, horasMes: 12.5 } })]);

    const titulos = Array.from(raiz().querySelectorAll<HTMLElement>('thead th')).map(t => t.textContent?.trim() ?? '');
    expect(titulos).toContain('Horas/mes (autor)');
    expect(titulos).toContain('Estim. líder · Personas');
    expect(titulos).toContain('Estim. líder · h/mes por persona');
    expect(titulos).not.toContain('Impacto · Personas');
    expect(titulos).not.toContain('Impacto · h/mes por persona');

    const celdas = Array.from(raiz().querySelectorAll<HTMLElement>('tbody tr td')).map(c => c.textContent?.trim() ?? '');
    expect(celdas[9]).toBe('3');
    expect(celdas[10]).toBe('12.5');
  });
});
