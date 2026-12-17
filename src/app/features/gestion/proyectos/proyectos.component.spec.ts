import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';

import { PersonaService } from '../../../core/services/persona.service';
import { ProyectoService } from '../../../core/services/proyecto.service';
import { ProyectosComponent } from './proyectos.component';

/** Los tipos: los dos base y uno propio. */
const tipos = [
  { id: 1, codigo: 'brigada', label: 'Brigada', semilla: true, activo: true },
  { id: 2, codigo: 'organizacional', label: 'Organizacional', semilla: true, activo: true },
  { id: 3, codigo: 'otro', label: 'Otro', semilla: false, activo: true }
];

const proyectos = [
  { id: 10, nombre: 'Proyecto A', idTipoProyecto: 1, tipo: 'brigada', tipoEtiqueta: 'Brigada', documentoLider: '10', nombreLider: 'Lina Líder', activo: true, propuestas: 3 },
  { id: 11, nombre: 'Proyecto B', idTipoProyecto: 1, tipo: 'brigada', tipoEtiqueta: 'Brigada', documentoLider: '11', nombreLider: 'Óscar Líder', activo: true, propuestas: 0 },
  { id: 12, nombre: 'Proyecto C', idTipoProyecto: 2, tipo: 'organizacional', tipoEtiqueta: 'Organizacional', documentoLider: '12', nombreLider: 'Lina Líder', activo: false, propuestas: 1 },
  { id: 13, nombre: 'Proyecto D', idTipoProyecto: 3, tipo: 'otro', tipoEtiqueta: 'Otro', documentoLider: '13', nombreLider: 'Óscar Líder', activo: true, propuestas: 2 }
];

describe('ProyectosComponent · mover proyectos de tipo', () => {
  let fixture: ComponentFixture<ProyectosComponent>;
  let api: jasmine.SpyObj<ProyectoService>;

  const raiz = () => fixture.nativeElement as HTMLElement;
  const textoModal = () => raiz().querySelector('.modal')?.textContent ?? '';
  const botones = (selector: string) => Array.from(raiz().querySelectorAll<HTMLButtonElement>(selector));
  const boton = (nombre: string) => botones('button').find(b => b.textContent?.includes(nombre));

  /** Espera a que se resuelvan las promesas (los modales de SweetAlert2). */
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    api = jasmine.createSpyObj<ProyectoService>('ProyectoService', ['tipos', 'listar', 'crearTipo', 'renombrarTipo', 'inactivarTipo', 'crear', 'actualizar', 'inactivar', 'moverTipo']);
    api.tipos.and.returnValue(of({ items: tipos, total: tipos.length }));
    api.listar.and.returnValue(of({ items: proyectos, total: proyectos.length }));
    api.moverTipo.and.returnValue(of({ resultados: [{ id: 10, ok: true, codigo: null, mensaje: null }] }));

    await TestBed.configureTestingModule({
      imports: [ProyectosComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ProyectoService, useValue: api },
        { provide: PersonaService, useValue: { lideres: () => of({ items: [], total: 0 }) } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProyectosComponent);
    fixture.detectChanges();
    await settle();
  });

  it('la tabla tiene una casilla por proyecto activo y un botón «Mover» por fila', () => {
    const casillas = Array.from(raiz().querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]'));
    expect(casillas.length).toBe(2);                                   // los dos activos del tipo «Brigada»

    const mover = Array.from(raiz().querySelectorAll<HTMLButtonElement>('button[aria-label^="Mover "]'));
    expect(mover.length).toBe(2);
    expect(mover[0].getAttribute('aria-label')).toBe('Mover Proyecto A a otro tipo');
  });

  it('«Mover seleccionados» se habilita con una o más casillas marcadas', () => {
    const masivos = botones('button').find(b => b.textContent?.includes('Mover seleccionados'))!;
    expect(masivos.disabled).toBeTrue();

    const casilla = raiz().querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!;
    casilla.click();
    fixture.detectChanges();

    expect(masivos.disabled).toBeFalse();
  });

  it('el modal ofrece los tipos de destino activos distintos del actual, con el resumen y la regla', () => {
    botones('button').find(b => b.getAttribute('aria-label') === 'Mover Proyecto A a otro tipo')!.click();
    fixture.detectChanges();

    expect(textoModal()).toContain('Mover proyectos a otro tipo');
    expect(textoModal()).toContain('Proyecto A');
    expect(textoModal()).toContain('3 propuesta(s) asociada(s)');
    expect(textoModal()).toContain('Las propuestas ya asociadas conservan su líder');
    expect(textoModal()).toContain('«Organizacional» con líder fija el líder de la propuesta; otro tipo no lo cambia');
    expect(textoModal()).not.toContain('Líder responsable');

    const opciones = Array.from(raiz().querySelectorAll<HTMLOptionElement>('#tipo-destino option')).map(o => o.textContent?.trim() ?? '');
    expect(opciones).toEqual(['Elegir…', 'Organizacional', 'Otro']);   // no el tipo actual («Brigada»)
  });

  it('sin destino elegido no se puede confirmar', () => {
    botones('button').find(b => b.getAttribute('aria-label') === 'Mover Proyecto A a otro tipo')!.click();
    fixture.detectChanges();

    const confirmar = Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button'))
      .find(b => b.textContent?.includes('Mover 1 proyecto'))!;
    expect(confirmar.disabled).toBeTrue();
  });

  it('al confirmar mueve los proyectos, muestra el resultado y recarga la lista', async () => {
    botones('button').find(b => b.getAttribute('aria-label') === 'Mover Proyecto A a otro tipo')!.click();
    fixture.detectChanges();

    const select = raiz().querySelector<HTMLSelectElement>('#tipo-destino')!;
    select.selectedIndex = 2;                                          // «Otro»
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button'))
      .find(b => b.textContent?.includes('Mover 1 proyecto'))!.click();
    fixture.detectChanges();
    await settle();

    expect(api.moverTipo).toHaveBeenCalledWith([10], 3);
    expect(textoModal()).toContain('proyecto(s) movidos');
    expect(textoModal()).toContain('Proyecto A: movido a «Otro»');
    expect(api.listar).toHaveBeenCalledTimes(2);                      // la recarga
  });

  it('un resultado parcial muestra los que salieron y los que fallaron con su mensaje', async () => {
    api.moverTipo.and.returnValue(of({
      resultados: [
        { id: 10, ok: true, codigo: null, mensaje: null },
        { id: 11, ok: false, codigo: 'MISMO_TIPO', mensaje: 'El proyecto ya es de ese tipo.' }
      ]
    }));

    const casillas = Array.from(raiz().querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]'));
    casillas[0].click();
    casillas[1].click();
    fixture.detectChanges();

    botones('button').find(b => b.textContent?.includes('Mover seleccionados'))!.click();
    fixture.detectChanges();

    const select = raiz().querySelector<HTMLSelectElement>('#tipo-destino')!;
    select.selectedIndex = 1;                                          // «Organizacional»
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button'))
      .find(b => b.textContent?.includes('Mover 2 proyecto'))!.click();
    fixture.detectChanges();
    await settle();

    expect(textoModal()).toContain('no se pudieron mover');
    expect(textoModal()).toContain('Proyecto A: movido a «Organizacional»');
    expect(textoModal()).toContain('El proyecto ya es de ese tipo.');
  });

  it('inactivar un tipo con proyectos activos avisa con «EN_USO» y ofrece moverlos', async () => {
    spyOn(Swal, 'fire').and.returnValue(Promise.resolve({ isConfirmed: true } as never));
    api.inactivarTipo.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409,
      error: { error: { code: 'EN_USO', message: 'El tipo tiene proyectos activos: inactívelos o cámbieles el tipo antes.' } }
    })));

    const inactivar = Array.from(raiz().querySelectorAll<HTMLButtonElement>('button[aria-label^="Inactivar Otro"]'))[0];
    inactivar.click();
    fixture.detectChanges();
    await settle();

    const aviso = raiz().querySelector('.alert-warning')!;
    expect(aviso.textContent).toContain('El tipo tiene proyectos activos');
    expect(aviso.textContent).toContain('Mover proyectos…');

    Array.from(raiz().querySelectorAll<HTMLButtonElement>('.alert-warning button'))
      .find(b => b.textContent?.includes('Mover proyectos'))!.click();
    fixture.detectChanges();

    // El modal abre con TODOS los proyectos activos de ese tipo preseleccionados.
    expect(textoModal()).toContain('Proyecto D');
    expect(textoModal()).toContain('2 propuesta(s) asociada(s)');
  });
});
