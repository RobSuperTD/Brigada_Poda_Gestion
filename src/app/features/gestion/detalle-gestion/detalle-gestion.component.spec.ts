import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PropuestaDetalleGestion, Seguimiento } from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { PerfilService, PERMISO_GESTIONAR } from '../../../core/services/perfil.service';
import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { SeguimientoService } from '../../../core/services/seguimiento.service';
import { DetalleGestionComponent } from './detalle-gestion.component';

/** Un seguimiento de la propuesta, con lo que cada prueba necesita cambiar. */
function seguimiento(cambios: Partial<Seguimiento> = {}): Seguimiento {
  return {
    id: 1,
    tipo: 'propuesta',
    idPropuesta: 7,
    titulo: 'Seguimiento a 30 días',
    descripcion: null,
    fechaProgramada: '2027-01-15T14:00:00.000Z',
    estado: 'programado',
    resultado: null,
    documentoResponsable: null,
    nombreResponsable: null,
    incluyeLider: true,
    origen: 'automatico',
    ...cambios
  };
}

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
    cantidadEventos: 0,
    umbralEventosAlerta: 20,
    asignacionRechazada: false,
    ...cambios
  };
}

describe('DetalleGestionComponent (brigada)', () => {
  let fixture: ComponentFixture<DetalleGestionComponent>;
  let gestion: jasmine.SpyObj<GestionService>;
  let seguimientosApi: jasmine.SpyObj<SeguimientoService>;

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

  async function abrir(d: PropuestaDetalleGestion, opciones: { seguimientos?: Seguimiento[] } = {}): Promise<void> {
    const items = opciones.seguimientos ?? [seguimiento()];
    seguimientosApi = jasmine.createSpyObj<SeguimientoService>('SeguimientoService', ['listar', 'crear', 'actualizar', 'cambiarEstado']);
    seguimientosApi.listar.and.returnValue(of({ items, total: items.length }));
    seguimientosApi.crear.and.returnValue(of(items[0]));
    seguimientosApi.actualizar.and.returnValue(of(items[0]));
    seguimientosApi.cambiarEstado.and.returnValue(of(items[0]));

    gestion = jasmine.createSpyObj<GestionService>('GestionService', ['obtener', 'eventos', 'cerrar', 'decisionBrigada', 'responsable', 'lider', 'proyecto', 'pasarSeguimiento']);
    gestion.obtener.and.returnValue(of(d));
    gestion.eventos.and.returnValue(of({ items: [], total: 0 }));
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
        { provide: SeguimientoService, useValue: seguimientosApi },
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
    expect(campo('imp-horas').disabled).toBeFalse();
    expect(boton('Cerrar propuesta')!.disabled).toBeTrue();
    expect(texto('.card:has(#imp-personas)')).toContain('Para cerrar hacen falta');

    campo('imp-personas').value = '3';
    campo('imp-personas').dispatchEvent(new Event('input'));
    campo('imp-horas').value = '12.5';
    campo('imp-horas').dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(boton('Cerrar propuesta')!.disabled).toBeFalse();
    expect(texto('.card:has(#imp-personas)')).toContain('37.5 h/mes en total');
  });

  it('el bloque «Impacto y cierre» solo existe en «En seguimiento»', async () => {
    await abrir(detalle({ estado: 'en_proceso' }));

    expect(raiz().querySelector('#imp-personas')).toBeNull();
    expect(boton('Cerrar propuesta')).toBeUndefined();
  });

  it('con decisión final «Mantener» el impacto también es obligatorio', async () => {
    await abrir(detalle({ estado: 'en_seguimiento', decisionFinal: 'mantener' }));

    expect(campo('imp-personas').disabled).toBeFalse();
    expect(boton('Cerrar propuesta')!.disabled).toBeTrue();
    expect(texto('.card:has(#imp-personas)')).toContain('Para cerrar hacen falta');
  });

  it('el impacto se precarga con la estimación del líder y se puede editar', async () => {
    await abrir(detalle({ estado: 'en_seguimiento', estimacionLider: { personas: 4, horasMes: 8 } }));

    expect(campo('imp-personas').value).toBe('4');
    expect(campo('imp-horas').value).toBe('8');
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

  it('cerrar pide confirmación y registra el impacto y el cierre en un solo paso', async () => {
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
    expect(texto('.modal')).toContain('Impacto: 3 persona(s) afectadas × 12.5 h/mes por persona = 37.5 h/mes en total.');
    expect(texto('.modal')).toContain('Al cerrar la propuesta se registra el impacto y los seguimientos pendientes se cancelan.');

    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find(b => b.textContent?.includes('Cerrar propuesta'))!.click();
    fixture.detectChanges();

    expect(gestion.cerrar).toHaveBeenCalledWith(7, { personas: 3, horasMes: 12.5 });
    expect(raiz().querySelector('.modal')).toBeNull();
  });

  it('el cierre advierte de los seguimientos programados que se van a cancelar', async () => {
    await abrir(detalle({ estado: 'en_seguimiento' }), {
      seguimientos: [
        seguimiento({ id: 1, titulo: 'Seguimiento a 30 días' }),
        seguimiento({ id: 2, titulo: 'Revisar con el equipo', fechaProgramada: '2027-02-01T15:00:00.000Z' }),
        seguimiento({ id: 3, titulo: 'Ya realizado', estado: 'realizado' })
      ]
    });
    campo('imp-personas').value = '3';
    campo('imp-personas').dispatchEvent(new Event('input'));
    campo('imp-horas').value = '12.5';
    campo('imp-horas').dispatchEvent(new Event('input'));
    fixture.detectChanges();

    boton('Cerrar propuesta')!.click();
    fixture.detectChanges();

    expect(texto('.modal')).toContain('Se cancelarán 2 seguimientos programados al cerrar');
    expect(texto('.modal')).toContain('Seguimiento a 30 días');
    expect(texto('.modal')).toContain('Revisar con el equipo');
    expect(texto('.modal')).not.toContain('Ya realizado');
  });

  it('sin seguimientos pendientes, el cierre no avisa de cancelaciones', async () => {
    await abrir(detalle({ estado: 'en_seguimiento' }), { seguimientos: [seguimiento({ estado: 'realizado' })] });
    campo('imp-personas').value = '3';
    campo('imp-personas').dispatchEvent(new Event('input'));
    campo('imp-horas').value = '12.5';
    campo('imp-horas').dispatchEvent(new Event('input'));
    fixture.detectChanges();

    boton('Cerrar propuesta')!.click();
    fixture.detectChanges();

    expect(texto('.modal')).not.toContain('Se cancelarán');
    expect(texto('.modal')).toContain('Al cerrar la propuesta se registra el impacto y los seguimientos pendientes se cancelan.');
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

  it('programar un seguimiento no elige responsable y manda la casilla del líder marcada', async () => {
    await abrir(detalle());

    const titulo = campo('seg-titulo');
    titulo.value = 'Revisar el avance';
    titulo.dispatchEvent(new Event('input'));
    const fecha = campo('seg-fecha');
    fecha.value = '2027-03-04T08:30';
    fecha.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(campo('seg-incluye-lider').checked).toBeTrue();
    expect(raiz().querySelector('#seg-resp')).toBeNull();

    boton('Programar')!.click();
    fixture.detectChanges();

    expect(seguimientosApi.crear).toHaveBeenCalledWith({
      idPropuesta: 7,
      titulo: 'Revisar el avance',
      descripcion: null,
      fechaProgramada: new Date('2027-03-04T08:30').toISOString(),
      incluyeLider: true
    });
  });

  it('un seguimiento programado se puede reprogramar y cambiar la casilla del líder', async () => {
    await abrir(detalle());

    boton('Reprogramar')!.click();
    fixture.detectChanges();
    await fixture.whenStable();          // el `ngModel` de la casilla aplica su valor en la vista
    fixture.detectChanges();

    const fecha = campo('seg-edit-fecha-1');
    expect(fecha).toBeTruthy();
    fecha.value = '2027-04-05T10:00';
    fecha.dispatchEvent(new Event('input'));
    const casilla = campo('seg-edit-lider-1') as HTMLInputElement;
    expect(casilla.checked).toBeTrue();
    casilla.click();
    fixture.detectChanges();

    boton('Guardar')!.click();
    fixture.detectChanges();

    expect(seguimientosApi.actualizar).toHaveBeenCalledWith(1, {
      idPropuesta: 7,
      titulo: 'Seguimiento a 30 días',
      descripcion: null,
      fechaProgramada: new Date('2027-04-05T10:00').toISOString(),
      incluyeLider: false
    });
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

  // ---------------------------------------------------------------- contador de eventos (§8.1)

  it('el chip de eventos cuenta los eventos de la línea de tiempo', async () => {
    await abrir(detalle({ cantidadEventos: 4, umbralEventosAlerta: 20 }));

    const chip = raiz().querySelector<HTMLElement>('.chip-eventos')!;
    expect(chip.textContent).toContain('4 eventos');
    expect(chip.textContent).not.toContain('Posible reproceso');
    expect(chip.classList.contains('chip-alerta')).toBeFalse();
  });

  it('desde el umbral, el chip avisa de un posible reproceso (con texto, no solo con color)', async () => {
    await abrir(detalle({ cantidadEventos: 20, umbralEventosAlerta: 20 }));

    const chip = raiz().querySelector<HTMLElement>('.chip-eventos')!;
    expect(chip.textContent).toContain('20 eventos');
    expect(chip.textContent).toContain('Posible reproceso');
    expect(chip.classList.contains('chip-alerta')).toBeTrue();
  });

  it('el chip de eventos baja a la línea de tiempo', async () => {
    await abrir(detalle({ cantidadEventos: 3 }));

    const linea = raiz().querySelector<HTMLElement>('#linea-tiempo')!;
    const bajar = spyOn(linea, 'scrollIntoView');

    raiz().querySelector<HTMLButtonElement>('.chip-eventos')!.click();
    fixture.detectChanges();

    expect(bajar).toHaveBeenCalled();
  });

  // ---------------------------------------------------------------- bloque «Impacto» (§8.1)

  it('la brigada ve las tres tarjetas de impacto: autor, líder e impacto y cierre', async () => {
    await abrir(detalle({
      personas: 4,
      estimacionLider: { personas: 3, horasMes: 12.5 },
      impacto: { personas: 5, horasMes: 2 }
    }));

    const tarjetas = Array.from(raiz().querySelectorAll<HTMLElement>('.tarjeta-impacto'));
    expect(tarjetas.length).toBe(3);
    expect(tarjetas[0].textContent).toContain('Estimación del autor');
    expect(tarjetas[0].textContent).toContain('Total de las personas');
    expect(tarjetas[1].textContent).toContain('Estimación del líder');
    expect(tarjetas[1].textContent).toContain('3 persona(s) × 12.5 h/mes por persona = 37.5 h/mes en total');
    expect(tarjetas[2].textContent).toContain('Impacto y cierre');
    expect(tarjetas[2].textContent).toContain('5 persona(s) × 2 h/mes por persona = 10 h/mes en total');
  });

  it('sin datos, las tarjetas de impacto lo dicen', async () => {
    await abrir(detalle({ personas: null }));

    const tarjetas = Array.from(raiz().querySelectorAll<HTMLElement>('.tarjeta-impacto'));
    expect(tarjetas[0].textContent).toContain('—');
    expect(tarjetas[1].textContent).toContain('El líder todavía no ha estimado el coste laboral.');
    expect(tarjetas[2].textContent).toContain('Todavía no se ha registrado el impacto.');
  });

  // ---------------------------------------------------------------- aviso «Asignación rechazada»

  it('la brigada ve el aviso «Asignación rechazada» con el proyecto, la justificación y los accesos', async () => {
    await abrir(detalle({
      asignacionRechazada: true,
      asignacionRechazadaDetalle: {
        fecha: '2026-12-16T14:00:00.000Z',
        lider: { documento: '10', nombre: 'Lina Líder' },
        proyecto: 'Taller semanal',
        justificacion: 'No es de mi área.'
      }
    }));

    const aviso = raiz().querySelector<HTMLElement>('.aviso-rechazo')!;
    expect(aviso).toBeTruthy();
    expect(aviso.textContent).toContain('Asignación rechazada');
    expect(aviso.textContent).toContain('Lina Líder');
    expect(aviso.textContent).toContain('Taller semanal');
    expect(aviso.textContent).toContain('No es de mi área.');
    expect(aviso.textContent).toContain('Líder');
    expect(aviso.textContent).toContain('Proyecto');
  });

  it('sin la marca, el aviso no aparece', async () => {
    await abrir(detalle({ asignacionRechazada: false }));

    expect(raiz().querySelector('.aviso-rechazo')).toBeNull();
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

  async function abrir(d: PropuestaDetalleGestion, opciones: { seguimientos?: Seguimiento[] } = {}): Promise<void> {
    const items = opciones.seguimientos ?? [];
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
        { provide: SeguimientoService, useValue: { listar: () => of({ items, total: items.length }) } },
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

  it('el líder ve los seguimientos en los que está involucrado, en solo lectura', async () => {
    await abrir(
      detalle({ estado: 'en_seguimiento', lider: { documento: '99', nombre: 'Yo Líder', origen: 'jerarquia', confirmado: true } }),
      { seguimientos: [seguimiento({ titulo: 'Seguimiento a 30 días' })] }
    );

    expect(texto('.card:has(app-badge-estado)')).toContain('Seguimiento a 30 días');
    expect(raiz().querySelector('#seg-titulo')).toBeNull();     // no puede programarlos
    expect(boton('Programar')).toBeUndefined();
    expect(boton('Realizado')).toBeUndefined();
    expect(boton('Reprogramar')).toBeUndefined();

    const tarjeta = Array.from(raiz().querySelectorAll<HTMLElement>('.card'))
      .find(c => c.querySelector('.card-header')?.textContent?.includes('Seguimientos'))!;
    expect(tarjeta.textContent).toContain('solo lectura');
  });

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

  it('el detalle muestra la justificación del líder y su estimación de coste laboral, con su total', async () => {
    await abrir(detalle({
      estado: 'en_revision',
      decisionFinal: null,
      decisionLider: 'simplificar',
      justificacionLider: 'La actividad ya no aporta valor.',
      estimacionLider: { personas: 3, horasMes: 12.5 },
      lider: { documento: '99', nombre: 'Yo Líder', origen: 'jerarquia', confirmado: true }
    }));

    const decisiones = Array.from(raiz().querySelectorAll<HTMLElement>('.card'))
      .find(c => c.querySelector('.card-header')?.textContent?.includes('Decisiones'))!;
    expect(decisiones.textContent).toContain('La actividad ya no aporta valor.');

    const impacto = Array.from(raiz().querySelectorAll<HTMLElement>('.card'))
      .find(c => c.querySelector('.card-header')?.textContent?.includes('Impacto'))!;
    expect(impacto.textContent).toContain('3 persona(s) × 12.5 h/mes por persona = 37.5 h/mes en total');
  });

  it('el líder ve solo las dos primeras tarjetas de impacto (no la de impacto y cierre)', async () => {
    await abrir(detalle({ estimacionLider: { personas: 3, horasMes: 12.5 }, impacto: { personas: 5, horasMes: 2 } }));

    const tarjetas = Array.from(raiz().querySelectorAll<HTMLElement>('.tarjeta-impacto'));
    expect(tarjetas.length).toBe(2);
    expect(tarjetas[0].textContent).toContain('Estimación del autor');
    expect(tarjetas[1].textContent).toContain('Estimación del líder');
  });

  it('el líder no ve el aviso «Asignación rechazada»', async () => {
    await abrir(detalle({
      asignacionRechazada: true,
      asignacionRechazadaDetalle: {
        fecha: '2026-12-16T14:00:00.000Z',
        lider: { documento: '10', nombre: 'Lina Líder' },
        proyecto: 'Taller semanal',
        justificacion: 'No es de mi área.'
      }
    }));

    expect(raiz().querySelector('.aviso-rechazo')).toBeNull();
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
