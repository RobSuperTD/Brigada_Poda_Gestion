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
      .listar({ alcance: 'backlog', estado: ['nueva', 'en_proceso'], proyecto: [3, 4], busqueda: '', sinGestionar: true, page: 2 })
      .subscribe();

    const peticion = http.expectOne(r => r.url === '/api/propuestas');
    expect(peticion.request.params.getAll('estado')).toEqual(['nueva', 'en_proceso']);
    expect(peticion.request.params.getAll('proyecto')).toEqual(['3', '4']);
    expect(peticion.request.params.get('alcance')).toBe('backlog');
    expect(peticion.request.params.get('sinGestionar')).toBe('true');
    expect(peticion.request.params.get('page')).toBe('2');
    expect(peticion.request.params.has('busqueda')).toBeFalse();
    peticion.flush({ items: [], total: 0, page: 2, pageSize: 25 });
  });

  it('las acciones usan los verbos y rutas del backend', () => {
    servicio.decisionBrigada(7, 'eliminar').subscribe();
    expect(http.expectOne('/api/propuestas/7/decision-brigada').request.method).toBe('PATCH');

    servicio.decisionLider(7, 'mantener').subscribe();
    expect(http.expectOne('/api/propuestas/7/decision-lider').request.method).toBe('PATCH');

    servicio.confirmar(7, 'simplificar').subscribe();
    expect(http.expectOne('/api/propuestas/7/confirmacion').request.method).toBe('POST');

    servicio.proyectos(7, [1, 2]).subscribe();
    const proyectos = http.expectOne('/api/propuestas/7/proyectos');
    expect(proyectos.request.method).toBe('PUT');
    expect(proyectos.request.body).toEqual({ idsProyecto: [1, 2] });

    servicio.enBloque('responsable', { ids: [1, 2], documento: '700001' }).subscribe();
    const bloque = http.expectOne('/api/propuestas/bulk/responsable');
    expect(bloque.request.body).toEqual({ ids: [1, 2], documento: '700001' });
  });
});
