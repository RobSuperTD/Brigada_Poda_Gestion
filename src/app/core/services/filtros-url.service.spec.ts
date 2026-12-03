import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';

import { FiltrosUrlService } from './filtros-url.service';

describe('FiltrosUrlService', () => {
  let servicio: FiltrosUrlService;
  let router: Router;

  function configurar(params: Record<string, string>): void {
    TestBed.resetTestingModule();

    TestBed.configureTestingModule({
      imports: [
        RouterTestingModule.withRoutes([{ path: 'backlog', component: class {} }])
      ],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(params) } } }
      ]
    });

    router = TestBed.inject(Router);
    servicio = TestBed.inject(FiltrosUrlService);
  }

  it('lee los filtros de la query string', () => {
    configurar({ criticidad: 'alta', horasMesMin: '10', requiereAprobacion: 'true' });

    const filtros = servicio.filtros();

    expect(filtros.criticidad).toBe('alta');
    expect(filtros.horasMesMin).toBe(10);
    expect(filtros.requiereAprobacion).toBeTrue();
  });

  it('descarta los valores vacios o con espacios', () => {
    configurar({ busqueda: '   ', estado: 'nueva' });

    const filtros = servicio.filtros();

    expect(filtros.busqueda).toBeUndefined();
    expect(filtros.estado).toEqual(['nueva']);
  });

  it('ignora un alcance desconocido', () => {
    configurar({ alcance: 'inventado' });

    expect(servicio.filtros().alcance).toBeUndefined();
  });

  it('escribe los filtros en la URL sin dejar los vacios', () => {
    configurar({});

    const navegar = spyOn(router, 'navigate').and.resolveTo(true);

    servicio.escribir({ criticidad: 'alta', busqueda: '' });

    expect(navegar).toHaveBeenCalled();
    const extras = navegar.calls.mostRecent().args[1] as unknown as { queryParams: Record<string, string> };
    expect(extras.queryParams['criticidad']).toBe('alta');
    expect(extras.queryParams['busqueda']).toBeUndefined();
  });
});
