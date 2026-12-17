import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PropuestaGestion, Seguimiento } from '../../../core/models/gestion.model';
import { GestionService } from '../../../core/services/gestion.service';
import { PerfilService, PERMISO_GESTIONAR } from '../../../core/services/perfil.service';
import { SeguimientoService } from '../../../core/services/seguimiento.service';
import { CalendarioComponent } from './calendario.component';

function propuesta(cambios: Partial<PropuestaGestion> = {}): PropuestaGestion {
  return {
    id: 42,
    actividad: 'Conciliar los pagos',
    horasMes: 10,
    horasAno: 120,
    datosIncompletos: false,
    estado: 'en_revision',
    confirmacionPendiente: false,
    liderNoDisponible: false,
    ...cambios
  };
}

describe('CalendarioComponent', () => {
  let fixture: ComponentFixture<CalendarioComponent>;
  let seguimientosApi: jasmine.SpyObj<SeguimientoService>;
  let gestion: jasmine.SpyObj<GestionService>;

  const raiz = () => fixture.nativeElement as HTMLElement;
  const texto = (selector: string) => raiz().querySelector(selector)?.textContent ?? '';
  const boton = (nombre: string) => Array.from(raiz().querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.includes(nombre));
  /** Un botón del modal abierto (el del pie). */
  const botonModal = (nombre: string) =>
    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find(b => b.textContent?.includes(nombre));
  const campo = (id: string) => raiz().querySelector<HTMLInputElement>(`#${id}`)!;

  async function abrir(opciones: { esBrigada?: boolean; items?: Seguimiento[] } = {}): Promise<void> {
    const items = opciones.items ?? [];
    seguimientosApi = jasmine.createSpyObj<SeguimientoService>('SeguimientoService', ['listar', 'crear']);
    seguimientosApi.listar.and.returnValue(of({ items, total: items.length }));
    seguimientosApi.crear.and.returnValue(of(items[0]));

    gestion = jasmine.createSpyObj<GestionService>('GestionService', ['listar']);
    gestion.listar.and.returnValue(of({ items: [propuesta()], total: 1, page: 1, pageSize: 10 }));

    await TestBed.configureTestingModule({
      imports: [CalendarioComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SeguimientoService, useValue: seguimientosApi },
        { provide: GestionService, useValue: gestion }
      ]
    }).compileComponents();

    TestBed.inject(PerfilService).perfil.set({
      documento: '99',
      nombre: 'Persona',
      esMiembroComite: true,
      esJefeInmediato: false,
      cantidadColaboradores: 0,
      permisos: opciones.esBrigada === false ? [] : [PERMISO_GESTIONAR]
    } as never);

    fixture = TestBed.createComponent(CalendarioComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('la brigada ve el botón para programar un seguimiento a una propuesta', async () => {
    await abrir();

    expect(boton('Programar seguimiento a una propuesta')).toBeDefined();
    expect(texto('.page-subtitle')).toContain('Seguimientos de las propuestas');
  });

  it('el líder ve el calendario sin botón de crear', async () => {
    await abrir({ esBrigada: false });

    expect(boton('Programar seguimiento a una propuesta')).toBeUndefined();
    expect(texto('.page-subtitle')).toContain('Seguimientos de sus propuestas en los que está involucrado');
  });

  it('el modal busca la propuesta por ID de Forms o actividad y la muestra con su número', async () => {
    await abrir();

    boton('Programar seguimiento a una propuesta')!.click();
    fixture.detectChanges();

    const buscador = campo('cal-busqueda');
    buscador.value = '42';
    buscador.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 400));
    fixture.detectChanges();

    expect(gestion.listar).toHaveBeenCalled();
    expect(gestion.listar.calls.mostRecent().args[0].busqueda).toBe('42');
    expect(texto('.modal')).toContain('#42 · Conciliar los pagos');
  });

  it('programar un seguimiento manda la propuesta, la fecha y la casilla del líder', async () => {
    await abrir();

    boton('Programar seguimiento a una propuesta')!.click();
    fixture.detectChanges();

    // Se elige la propuesta de la lista (la búsqueda ya filtró una sola).
    const buscador = campo('cal-busqueda');
    buscador.value = '42';
    buscador.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 400));
    fixture.detectChanges();

    const opciones = Array.from(raiz().querySelectorAll<HTMLButtonElement>('.list-group-item-action'));
    opciones[0].click();
    fixture.detectChanges();

    const titulo = campo('cal-titulo');
    titulo.value = 'Revisar el avance';
    titulo.dispatchEvent(new Event('input'));
    const fecha = campo('cal-fecha');
    fecha.value = '2027-03-04T08:30';
    fecha.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(campo('cal-incluye-lider').checked).toBeTrue();
    expect(raiz().querySelector('#cal-resp')).toBeNull();   // el responsable ya no se elige

    botonModal('Programar')!.click();
    fixture.detectChanges();

    expect(seguimientosApi.crear).toHaveBeenCalledWith({
      idPropuesta: 42,
      titulo: 'Revisar el avance',
      descripcion: null,
      fechaProgramada: new Date('2027-03-04T08:30').toISOString(),
      incluyeLider: true
    });
  });

  it('sin propuesta, título o fecha, avisa qué falta', async () => {
    await abrir();

    boton('Programar seguimiento a una propuesta')!.click();
    fixture.detectChanges();

    botonModal('Programar')!.click();
    fixture.detectChanges();

    expect(seguimientosApi.crear).not.toHaveBeenCalled();
  });
});
