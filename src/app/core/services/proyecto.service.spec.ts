import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { ProyectoService } from './proyecto.service';

describe('ProyectoService', () => {
  let servicio: ProyectoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    servicio = TestBed.inject(ProyectoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('mueve proyectos a otro tipo, de uno en uno o en bloque', () => {
    let resultado: unknown;

    servicio.moverTipo([1, 2], 5).subscribe(r => (resultado = r));

    const peticion = http.expectOne(`${environment.apis.backend}/proyectos/mover-tipo`);

    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual({ ids: [1, 2], idTipoProyecto: 5 });

    peticion.flush({
      resultados: [
        { id: 1, ok: true, codigo: null, mensaje: null },
        { id: 2, ok: false, codigo: 'MISMO_TIPO', mensaje: 'El proyecto ya es de ese tipo.' }
      ]
    });

    expect(resultado).toEqual({
      resultados: [
        { id: 1, ok: true, codigo: null, mensaje: null },
        { id: 2, ok: false, codigo: 'MISMO_TIPO', mensaje: 'El proyecto ya es de ese tipo.' }
      ]
    });
  });

  it('lista los proyectos, con o sin inactivos', () => {
    servicio.listar(true).subscribe();

    const peticion = http.expectOne(r => r.url === `${environment.apis.backend}/proyectos`);
    expect(peticion.request.method).toBe('GET');
    expect(peticion.request.params.get('incluirInactivos')).toBe('true');

    peticion.flush({ items: [], total: 0 });
  });
});
