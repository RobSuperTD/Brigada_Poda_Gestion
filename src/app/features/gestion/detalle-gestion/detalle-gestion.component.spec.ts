import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PropuestaDetalleGestion } from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { PerfilService, PERMISO_GESTIONAR } from '../../../core/services/perfil.service';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { SeguimientoService } from '../../../core/services/seguimiento.service';
import { DetalleGestionComponent } from './detalle-gestion.component';

function detalle(cambios: Partial<PropuestaDetalleGestion> = {}): PropuestaDetalleGestion {
  return {
    id: 7,
    actividad: 'Conciliar manualmente los pagos de proveedores',
    estado: 'en_proceso',
    horasMes: 10,
    horasAno: 120,
    datosIncompletos: false,
    afectacion: [],
    otrasAreas: [],
    herramientas: [],
    decisionFinal: 'eliminar',
    confirmacionPendiente: false,
    liderNoDisponible: false,
    lider: { documento: '10', nombre: 'Lina Líder', cargo: 'JEFE', confirmado: true },
    responsable: { documento: '20', nombre: 'Rafael Responsable' },
    proyecto: { id: 1, nombre: 'Taller semanal', tipo: 'brigada' },
    impacto: null,
    ...cambios
  };
}

describe('DetalleGestionComponent (brigada)', () => {
  let fixture: ComponentFixture<DetalleGestionComponent>;
  let gestion: jasmine.SpyObj<GestionService>;

  const raiz = () => fixture.nativeElement as HTMLElement;
  const texto = (selector: string) => raiz().querySelector(selector)?.textContent ?? '';
  const boton = (nombre: string) => Array.from(raiz().querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.includes(nombre));
  const campo = (id: string) => raiz().querySelector<HTMLInputElement>(`#${id}`)!;

  async function abrir(d: PropuestaDetalleGestion): Promise<void> {
    gestion = jasmine.createSpyObj<GestionService>('GestionService', ['obtener', 'eventos', 'impacto', 'cerrar', 'decisionBrigada', 'responsable', 'lider', 'proyecto']);
    gestion.obtener.and.returnValue(of(d));
    gestion.eventos.and.returnValue(of({ items: [], total: 0 }));
    gestion.impacto.and.returnValue(of(d));
    gestion.cerrar.and.returnValue(of({ ...d, estado: 'cerrada' }));
    gestion.decisionBrigada.and.returnValue(of(d));

    await TestBed.configureTestingModule({
      imports: [DetalleGestionComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '7' } } } },
        { provide: GestionService, useValue: gestion },
        { provide: ProyectoService, useValue: { listar: () => of({ items: [{ id: 1, nombre: 'Taller semanal', idTipoProyecto: 1, tipo: 'brigada', tipoEtiqueta: 'Brigada', activo: true, propuestas: 1 }] }) } },
        { provide: SeguimientoService, useValue: { listar: () => of({ items: [] }) } },
        { provide: PersonaService, useValue: {
            miembrosBrigada: () => of({ items: [{ documento: '20', nombre: 'Rafael Responsable' }] }),
            lideres: () => of({
              items: [
                { documento: '10', nombre: 'Lina Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true },
                { documento: '11', nombre: 'Óscar Líder', cargo: 'ANALISTA', area: 'PLANEACIÓN', subarea: null, tieneCorreo: false }
              ],
              total: 2
            })
          } }
      ]
    }).compileComponents();

    TestBed.inject(PerfilService).perfil.set({
      documento: '99', nombre: 'Brigada', esMiembroComite: true, esJefeInmediato: false, cantidadColaboradores: 0, permisos: [PERMISO_GESTIONAR]
    } as never);

    fixture = TestBed.createComponent(DetalleGestionComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(c => (c.innerHTML = '')));

  it('destaca la actividad y el estado, con una frase que lo explica', async () => {
    await abrir(detalle());

    expect(texto('.actividad')).toContain('Conciliar manualmente los pagos de proveedores');
    expect(texto('.estado-panel app-badge-estado')).toContain('En proceso');
    expect(raiz().querySelector('.estado-badge.grande')).not.toBeNull();
    expect(texto('.estado-panel')).toContain('Hay decisión final');
  });

  it('el líder, el responsable y el proyecto aparecen ya en sus selectores, con el valor actual', async () => {
    await abrir(detalle());

    expect(campo('lider').value).toBe('Lina Líder');
    expect(campo('resp').value).toBe('Rafael Responsable');
    expect(campo('proyecto').value).toBe('Taller semanal');
  });

  it('con decisión final el líder queda bloqueado, con su motivo', async () => {
    await abrir(detalle());

    expect(campo('lider').disabled).toBeTrue();
    expect(texto('.card:has(#lider)')).toContain('No se puede cambiar: ya hay decisión final');
  });

  it('los campos de impacto están a la vista y «Cerrar propuesta» se habilita solo con valores válidos', async () => {
    await abrir(detalle());
    expect(campo('imp-personas').disabled).toBeFalse();
    expect(boton('Cerrar propuesta')!.disabled).toBeTrue();
    expect(texto('.card:has(#imp-personas)')).toContain('Para cerrar hacen falta');

    campo('imp-personas').value = '3';
    campo('imp-personas').dispatchEvent(new Event('input'));
    campo('imp-horas').value = '12.5';
    campo('imp-horas').dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(boton('Cerrar propuesta')!.disabled).toBeFalse();
  });

  it('el selector del líder ofrece la lista de líderes, filtrada en el navegador', async () => {
    await abrir(detalle({ estado: 'en_revision', decisionFinal: null }));

    const campoLider = campo('lider');
    campoLider.click();
    fixture.detectChanges();

    const opciones = Array.from(document.querySelectorAll('[role="option"]')).map(o => o.textContent ?? '');
    expect(opciones.length).toBe(2);
    expect(opciones[0]).toContain('Lina Líder');
    expect(opciones[1]).toContain('sin correo');

    campoLider.value = '11';
    campoLider.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const filtradas = Array.from(document.querySelectorAll('[role="option"]')).map(o => o.textContent ?? '');
    expect(filtradas.length).toBe(1);
    expect(filtradas[0]).toContain('Óscar Líder');
  });

  it('cerrar pide confirmación y, con los valores sin guardar, los registra antes de cerrar', async () => {
    await abrir(detalle());
    campo('imp-personas').value = '3';
    campo('imp-personas').dispatchEvent(new Event('input'));
    campo('imp-horas').value = '12.5';
    campo('imp-horas').dispatchEvent(new Event('input'));
    fixture.detectChanges();

    boton('Cerrar propuesta')!.click();
    fixture.detectChanges();

    expect(gestion.cerrar).not.toHaveBeenCalled();
    expect(texto('.modal')).toContain('¿Cerrar la propuesta #7?');
    expect(texto('.modal')).toContain('3 persona(s) afectadas y 12.5 horas al mes liberadas (se registra antes de cerrar)');

    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find(b => b.textContent?.includes('Cerrar propuesta'))!.click();
    fixture.detectChanges();

    expect(gestion.impacto).toHaveBeenCalledWith(7, 3, 12.5);
    expect(gestion.cerrar).toHaveBeenCalledWith(7);
    expect(raiz().querySelector('.modal')).toBeNull();
  });

  it('cancelar la confirmación no ejecuta nada', async () => {
    await abrir(detalle({ estado: 'en_revision', decisionFinal: null, decisionBrigada: null }));
    const select = raiz().querySelector<HTMLSelectElement>('#dec-brigada')!;
    select.value = 'eliminar';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    boton('Registrar')!.click();
    fixture.detectChanges();
    expect(texto('.modal')).toContain('¿Registrar «Eliminar» como decisión de la brigada sobre la propuesta #7?');

    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find(b => b.textContent?.includes('Cancelar'))!.click();
    fixture.detectChanges();

    expect(gestion.decisionBrigada).not.toHaveBeenCalled();
    expect(raiz().querySelector('.modal')).toBeNull();
  });
});
