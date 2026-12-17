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
  /** El botón principal del modal abierto. */
  const botonModal = (nombre: string) =>
    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find(b => b.textContent?.includes(nombre));

  /** La fecha y la hora de un ISO UTC, en hora local del navegador (formato `datetime-local`). */
  function enLocal(iso: string): string {
    const fecha = new Date(iso);
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    const horas = String(fecha.getHours()).padStart(2, '0');
    const minutos = String(fecha.getMinutes()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}T${horas}:${minutos}`;
  }

  async function abrir(d: PropuestaDetalleGestion): Promise<void> {
    gestion = jasmine.createSpyObj<GestionService>('GestionService', ['obtener', 'eventos', 'impacto', 'cerrar', 'decisionBrigada', 'responsable', 'lider', 'proyecto', 'pasarSeguimiento']);
    gestion.obtener.and.returnValue(of(d));
    gestion.eventos.and.returnValue(of({ items: [], total: 0 }));
    gestion.impacto.and.returnValue(of(d));
    gestion.cerrar.and.returnValue(of({ ...d, estado: 'cerrada' }));
    gestion.decisionBrigada.and.returnValue(of(d));
    gestion.pasarSeguimiento.and.returnValue(of({ ...d, estado: 'en_seguimiento' }));

    await TestBed.configureTestingModule({
      imports: [DetalleGestionComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '7' } } } },
        { provide: GestionService, useValue: gestion },
        { provide: ProyectoService, useValue: { listar: () => of({ items: [{ id: 1, nombre: 'Taller semanal', idTipoProyecto: 1, tipo: 'brigada', tipoEtiqueta: 'Brigada', activo: true, propuestas: 1 }] }) } },
        { provide: SeguimientoService, useValue: { listar: () => of({ items: [
          {
            id: 1, tipo: 'propuesta', idPropuesta: 7, titulo: 'Seguimiento a 30 días', descripcion: null,
            fechaProgramada: '2027-01-15T14:00:00.000Z', estado: 'programado', resultado: null,
            documentoResponsable: null, nombreResponsable: null, incluyeLider: true, origen: 'automatico'
          }
        ] }) } },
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
    await abrir(detalle({ estado: 'en_seguimiento' }));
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

  it('en «En proceso» el cierre pide pasar a seguimiento antes', async () => {
    await abrir(detalle({ estado: 'en_proceso' }));

    expect(boton('Cerrar propuesta')!.disabled).toBeTrue();
    expect(texto('.card:has(#imp-personas)')).toContain('Primero pasa la propuesta a seguimiento');
  });

  it('con decisión final «Mantener» el cierre no pide impacto', async () => {
    await abrir(detalle({ estado: 'en_seguimiento', decisionFinal: 'mantener' }));

    expect(campo('imp-personas').disabled).toBeTrue();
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
    await abrir(detalle({ estado: 'en_seguimiento' }));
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

  it('los seguimientos sin responsable lo dicen y los automáticos lo señalan', async () => {
    await abrir(detalle());

    const tarjeta = Array.from(raiz().querySelectorAll<HTMLElement>('.card'))
      .find(c => c.querySelector('.card-header')?.textContent?.includes('Seguimientos'))!;

    expect(tarjeta.textContent).toContain('Sin responsable');
    expect(tarjeta.textContent).toContain('Automático');
  });

  // ---------------------------------------------------------------- «Pasar a seguimiento»

  it('«Pasar a seguimiento» se ofrece a la brigada, en proceso y con decisión final', async () => {
    await abrir(detalle({ estado: 'en_proceso', decisionFinal: 'simplificar' }));
    expect(boton('Pasar a seguimiento')).toBeDefined();
  });

  it('«Pasar a seguimiento» no se ofrece sin decisión final', async () => {
    await abrir(detalle({ estado: 'en_proceso', decisionFinal: null }));
    expect(boton('Pasar a seguimiento')).toBeUndefined();
  });

  it('«Pasar a seguimiento» no se ofrece fuera de «En proceso»', async () => {
    await abrir(detalle({ estado: 'en_seguimiento', decisionFinal: 'simplificar' }));
    expect(boton('Pasar a seguimiento')).toBeUndefined();
  });

  it('el modal propone la fecha y la hora sugeridas, en hora local, y las deja cambiar', async () => {
    await abrir(detalle({ estado: 'en_proceso', decisionFinal: 'simplificar', fechaSeguimientoSugerida: '2027-01-15T14:00:00.000Z' }));

    boton('Pasar a seguimiento')!.click();
    fixture.detectChanges();
    await fixture.whenStable();          // el `ngModel` del modal aplica su valor en la vista
    fixture.detectChanges();

    expect(texto('.modal')).toContain('¿Pasar la propuesta #7 a seguimiento?');
    expect(texto('.modal')).toContain('Se creará un seguimiento a 30 días');
    expect(campo('fecha-seguimiento').value).toBe(enLocal('2027-01-15T14:00:00.000Z'));
  });

  it('no se puede confirmar con la fecha vacía o pasada', async () => {
    await abrir(detalle({ estado: 'en_proceso', decisionFinal: 'simplificar', fechaSeguimientoSugerida: '2027-01-15T14:00:00.000Z' }));

    boton('Pasar a seguimiento')!.click();
    fixture.detectChanges();
    expect(botonModal('Pasar a seguimiento')!.disabled).toBeFalse();

    const fecha = campo('fecha-seguimiento');
    fecha.value = '';
    fecha.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(botonModal('Pasar a seguimiento')!.disabled).toBeTrue();

    fecha.value = enLocal('2020-01-15T14:00:00.000Z');
    fecha.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(botonModal('Pasar a seguimiento')!.disabled).toBeTrue();
  });

  it('al confirmar, la propuesta pasa a seguimiento con la fecha y la hora en ISO UTC', async () => {
    await abrir(detalle({ estado: 'en_proceso', decisionFinal: 'simplificar', fechaSeguimientoSugerida: '2027-01-15T14:00:00.000Z' }));

    boton('Pasar a seguimiento')!.click();
    fixture.detectChanges();

    const fecha = campo('fecha-seguimiento');
    fecha.value = '2027-02-03T08:30';
    fecha.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    botonModal('Pasar a seguimiento')!.click();
    fixture.detectChanges();

    expect(gestion.pasarSeguimiento).toHaveBeenCalledWith(7, new Date('2027-02-03T08:30').toISOString());
    expect(raiz().querySelector('.modal')).toBeNull();
  });
});

describe('DetalleGestionComponent (líder)', () => {
  let fixture: ComponentFixture<DetalleGestionComponent>;
  let gestion: jasmine.SpyObj<GestionService>;

  const raiz = () => fixture.nativeElement as HTMLElement;
  const texto = (selector: string) => raiz().querySelector(selector)?.textContent ?? '';
  const boton = (nombre: string) => Array.from(raiz().querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.includes(nombre));
  const botonModal = (nombre: string) =>
    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find(b => b.textContent?.includes(nombre));
  const campo = (id: string) => raiz().querySelector<HTMLElement>(`#${id}`)!;

  /** Escribe en un campo del modal abierto. */
  function escribir(id: string, valor: string): void {
    const input = raiz().querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  /** Elige la decisión en el modal (los radios). */
  function elegirDecision(valor: string): void {
    raiz().querySelector<HTMLInputElement>(`#dl-${valor}`)!.click();
    fixture.detectChanges();
  }

  async function abrir(d: PropuestaDetalleGestion): Promise<void> {
    gestion = jasmine.createSpyObj<GestionService>('GestionService', ['obtener', 'eventos', 'decisionLider', 'rechazarAsignacion']);
    gestion.obtener.and.returnValue(of(d));
    gestion.eventos.and.returnValue(of({ items: [], total: 0 }));
    gestion.decisionLider.and.returnValue(of({ ...d, decisionLider: 'eliminar' }));
    gestion.rechazarAsignacion.and.returnValue(of({ rechazada: true }));

    await TestBed.configureTestingModule({
      imports: [DetalleGestionComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '7' } } } },
        { provide: GestionService, useValue: gestion },
        { provide: ProyectoService, useValue: { listar: () => of({ items: [] }) } },
        { provide: SeguimientoService, useValue: { listar: () => of({ items: [] }) } },
        { provide: PersonaService, useValue: {
            miembrosBrigada: () => of({ items: [] }),
            lideres: () => of({
              items: [
                { documento: '10', nombre: 'Lina Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true },
                { documento: '11', nombre: 'Óscar Líder', cargo: 'ANALISTA', area: 'PLANEACIÓN', subarea: null, tieneCorreo: false },
                { documento: '99', nombre: 'Yo Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true }
              ],
              total: 3
            })
          } }
      ]
    }).compileComponents();

    TestBed.inject(PerfilService).perfil.set({
      documento: '99', nombre: 'Yo Líder', esMiembroComite: false, esJefeInmediato: true, cantidadColaboradores: 0, permisos: []
    } as never);

    fixture = TestBed.createComponent(DetalleGestionComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(c => (c.innerHTML = '')));

  it('el líder decide desde el modal, con justificación y estimación de coste laboral', async () => {
    await abrir(detalle({ estado: 'en_revision', decisionFinal: null, decisionLider: null, lider: { documento: '99', nombre: 'Yo Líder', origen: 'jerarquia', confirmado: true } }));

    expect(boton('Decidir')).toBeDefined();

    boton('Decidir')!.click();
    fixture.detectChanges();

    expect(texto('.modal')).toContain('No menciones al autor de la propuesta');
    expect(texto('.modal')).toContain('Personas que hoy hacen esta actividad o dependen de ella.');
    expect(texto('.modal')).toContain('Horas que cada una de esas personas dedica a la actividad en un mes.');

    elegirDecision('eliminar');
    escribir('dl-justificacion', 'La actividad ya no aporta valor.');
    escribir('dl-personas', '3');
    escribir('dl-horas', '12.5');
    fixture.detectChanges();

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

  it('el detalle muestra la justificación y la estimación de coste laboral del líder, con su total', async () => {
    await abrir(detalle({
      estado: 'en_revision',
      decisionFinal: null,
      decisionLider: 'simplificar',
      justificacionLider: 'La actividad ya no aporta valor.',
      estimacionLider: { personas: 3, horasMes: 12.5 },
      lider: { documento: '99', nombre: 'Yo Líder', origen: 'jerarquia', confirmado: true }
    }));

    const tarjeta = Array.from(raiz().querySelectorAll<HTMLElement>('.card'))
      .find(c => c.querySelector('.card-header')?.textContent?.includes('Decisiones'))!;

    expect(tarjeta.textContent).toContain('La actividad ya no aporta valor.');
    expect(tarjeta.textContent).toContain('3 persona(s) × 12.5 h/mes por persona = 37.5 h/mes en total');
  });
  it('al rechazar la asignación se eligen el nuevo líder y la justificación', async () => {
    await abrir(detalle({ estado: 'en_revision', decisionFinal: null, decisionLider: null, lider: { documento: '99', nombre: 'Yo Líder', origen: 'jerarquia', confirmado: true } }));

    boton('Decidir')!.click();
    fixture.detectChanges();

    elegirDecision('rechazar');
    escribir('dl-justificacion', 'Esta actividad no es de mi área.');
    fixture.detectChanges();

    const campoLider = campo('dl-nuevo-lider') as HTMLInputElement;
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

  it('si el líder llegó por un proyecto, el rechazo no pide un nuevo líder', async () => {
    await abrir(detalle({ estado: 'en_revision', decisionFinal: null, decisionLider: null, lider: { documento: '99', nombre: 'Yo Líder', origen: 'proyecto', confirmado: true } }));

    boton('Decidir')!.click();
    fixture.detectChanges();

    elegirDecision('rechazar');
    escribir('dl-justificacion', 'El proyecto no es de mi área.');
    fixture.detectChanges();

    expect(texto('.modal')).toContain('Se quitará el proyecto y la propuesta volverá a la brigada');
    expect(raiz().querySelector('#dl-nuevo-lider')).toBeNull();

    botonModal('Continuar')!.click();
    fixture.detectChanges();
    botonModal('Rechazar asignación')!.click();
    fixture.detectChanges();

    expect(gestion.rechazarAsignacion).toHaveBeenCalledWith(7, {
      justificacion: 'El proyecto no es de mi área.',
      documentoNuevoLider: null
    });
  });
});
