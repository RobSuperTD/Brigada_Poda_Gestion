import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { GestionService } from './gestion.service';

describe('GestionService', () => {
  let http: HttpTestingController;
  let servicio: GestionService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    servicio = TestBed.inject(GestionService);
  });

  afterEach(() => http.verify());

  it('arma la consulta con filtros múltiples repetidos y omite los vacíos', () => {
    servicio
      .listar({ alcance: 'backlog', estado: ['nueva', 'en_proceso'], proyecto: [3, 4], busqueda: '', page: 2 })
      .subscribe();

    const peticion = http.expectOne(r => r.url === '/api/propuestas');
    expect(peticion.request.params.getAll('estado')).toEqual(['nueva', 'en_proceso']);
    expect(peticion.request.params.getAll('proyecto')).toEqual(['3', '4']);
    expect(peticion.request.params.get('alcance')).toBe('backlog');
    expect(peticion.request.params.get('page')).toBe('2');
    expect(peticion.request.params.has('busqueda')).toBeFalse();
    peticion.flush({ items: [], total: 0, page: 2, pageSize: 25 });
  });

  it('las acciones usan los verbos y rutas del backend', () => {
    servicio.decisionBrigada(7, 'eliminar').subscribe();
    expect(http.expectOne('/api/propuestas/7/decision-brigada').request.method).toBe('PATCH');

    servicio.confirmar(7, 'simplificar').subscribe();
    expect(http.expectOne('/api/propuestas/7/confirmacion').request.method).toBe('POST');

    servicio.proyecto(7, 4).subscribe();
    const proyecto = http.expectOne('/api/propuestas/7/proyecto');
    expect(proyecto.request.method).toBe('PUT');
    expect(proyecto.request.body).toEqual({ idProyecto: 4 });

    servicio.enBloque('responsable', { ids: [1, 2], documento: '700001' }).subscribe();
    const bloque = http.expectOne('/api/propuestas/bulk/responsable');
    expect(bloque.request.body).toEqual({ ids: [1, 2], documento: '700001' });
  });

  it('la decisión del líder lleva el camino, la justificación y la estimación', () => {
    servicio
      .decisionLider(7, { camino: 'eliminar', justificacion: 'La actividad ya no aporta valor.', cantidadPersonas: 3, horasMes: 12.5 })
      .subscribe();

    const peticion = http.expectOne('/api/propuestas/7/decision-lider');
    expect(peticion.request.method).toBe('PATCH');
    expect(peticion.request.body).toEqual({
      camino: 'eliminar',
      justificacion: 'La actividad ya no aporta valor.',
      cantidadPersonas: 3,
      horasMes: 12.5
    });
    peticion.flush({});
  });

  it('el rechazo de la asignación va a su endpoint y devuelve «rechazada»', () => {
    let respuesta: { rechazada: boolean } | undefined;
    servicio.rechazarAsignacion(7, { justificacion: 'No es mi área.', documentoNuevoLider: '700002' }).subscribe(r => (respuesta = r));

    const peticion = http.expectOne('/api/propuestas/7/rechazar-asignacion');
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual({ justificacion: 'No es mi área.', documentoNuevoLider: '700002' });

    peticion.flush({ rechazada: true });
    expect(respuesta).toEqual({ rechazada: true });
  });

  it('el rechazo por proyecto no envía el nuevo líder', () => {
    servicio.rechazarAsignacion(7, { justificacion: 'El proyecto no es de mi área.', documentoNuevoLider: null }).subscribe();

    const peticion = http.expectOne('/api/propuestas/7/rechazar-asignacion');
    expect(peticion.request.body).toEqual({ justificacion: 'El proyecto no es de mi área.' });
    peticion.flush({ rechazada: true });
  });

  it('el cierre va con el impacto: personas y horas por persona, en un solo paso', () => {
    servicio.cerrar(7, { personas: 3, horasMes: 12.5 }).subscribe();

    const peticion = http.expectOne('/api/propuestas/7/cerrar');
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual({ cantidadPersonas: 3, horasMes: 12.5 });
    peticion.flush({});
  });

  it('«pasar a seguimiento» va al endpoint propio y lleva la fecha solo si la hay', () => {
    servicio.pasarSeguimiento(7, '2027-01-15T14:00:00.000Z').subscribe();
    const conFecha = http.expectOne('/api/propuestas/7/pasar-seguimiento');
    expect(conFecha.request.method).toBe('POST');
    expect(conFecha.request.body).toEqual({ fechaSeguimiento: '2027-01-15T14:00:00.000Z' });
    conFecha.flush({});

    servicio.pasarSeguimiento(7).subscribe();
    const sinFecha = http.expectOne('/api/propuestas/7/pasar-seguimiento');
    expect(sinFecha.request.body).toEqual({});
    sinFecha.flush({});
  });
});
