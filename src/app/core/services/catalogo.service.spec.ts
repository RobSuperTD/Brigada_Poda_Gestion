import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../environments/environment';
import { CatalogoService } from './catalogo.service';

describe('CatalogoService', () => {
  let servicio: CatalogoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    servicio = TestBed.inject(CatalogoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('devuelve las areas con sus subareas desde la fuente externa', () => {
    let resultado: unknown;

    servicio.areas().subscribe(areas => (resultado = areas));

    const peticion = http.expectOne(`${environment.apis.backend}/organizacion/areas`);

    expect(peticion.request.method).toBe('GET');
    peticion.flush([
      {
        area: 'PRODUCCION',
        label: 'Producción',
        subareas: [{ subarea: 'PRODUCCION SUPER', label: 'Producción Super' }]
      }
    ]);

    expect(resultado).toEqual([
      {
        area: 'PRODUCCION',
        label: 'Producción',
        subareas: [{ subarea: 'PRODUCCION SUPER', label: 'Producción Super' }]
      }
    ]);
  });

  it('cachea los catalogos para no pedirlos dos veces', () => {
    let primera: unknown;
    let segunda: unknown;

    servicio.listar('criticidad').subscribe(items => (primera = items));
    http.expectOne(`${environment.apis.backend}/catalogos/criticidad`).flush([
      { id: 1, valor: 'baja', label: 'Baja', descripcion: null }
    ]);

    servicio.listar('criticidad').subscribe(items => (segunda = items));

    http.expectNone(`${environment.apis.backend}/catalogos/criticidad`);
    expect(segunda).toBe(primera);
  });
});
