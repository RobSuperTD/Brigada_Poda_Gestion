import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { PersonaService } from './persona.service';

describe('PersonaService', () => {
  let servicio: PersonaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    servicio = TestBed.inject(PersonaService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('trae la lista completa de líderes, sin paginar', () => {
    let resultado: unknown;

    servicio.lideres().subscribe(r => (resultado = r));

    const peticion = http.expectOne(`${environment.apis.backend}/lideres`);

    expect(peticion.request.method).toBe('GET');
    expect(peticion.request.params.keys().length).toBe(0);

    peticion.flush({
      items: [
        { documento: '10', nombre: 'Lina Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true },
        { documento: '11', nombre: 'Óscar Líder', cargo: 'ANALISTA', area: 'PLANEACIÓN', subarea: null, tieneCorreo: false }
      ],
      total: 2
    });

    expect(resultado).toEqual({
      items: [
        { documento: '10', nombre: 'Lina Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true },
        { documento: '11', nombre: 'Óscar Líder', cargo: 'ANALISTA', area: 'PLANEACIÓN', subarea: null, tieneCorreo: false }
      ],
      total: 2
    });
  });

  it('busca personas en el servidor por texto y límite', () => {
    servicio.buscar('an', 10).subscribe();

    const peticion = http.expectOne(r => r.url === `${environment.apis.backend}/personas`);

    expect(peticion.request.method).toBe('GET');
    expect(peticion.request.params.get('q')).toBe('an');
    expect(peticion.request.params.get('limite')).toBe('10');

    peticion.flush({ items: [], total: 0 });
  });

  it('trae los miembros de la brigada', () => {
    servicio.miembrosBrigada().subscribe();

    const peticion = http.expectOne(`${environment.apis.backend}/miembros-brigada`);

    expect(peticion.request.method).toBe('GET');
    peticion.flush({ items: [], total: 0 });
  });
});
