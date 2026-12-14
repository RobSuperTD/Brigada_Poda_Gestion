import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { funcionalidadGuard } from '../guards/funcionalidad.guard';
import { FuncionalidadesService } from './funcionalidades.service';

describe('FuncionalidadesService', () => {
  let http: HttpTestingController;
  let servicio: FuncionalidadesService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    servicio = TestBed.inject(FuncionalidadesService);
  });

  it('asume todo apagado hasta conocer la respuesta y la pide una sola vez', () => {
    expect(servicio.habilitada('olas')).toBeFalse();

    let primera: boolean | undefined;
    let segunda: boolean | undefined;
    servicio.asegurar().subscribe(f => (primera = f.olas));
    servicio.asegurar().subscribe(f => (segunda = f.olas));

    const peticiones = http.match('/api/config/funcionalidades');
    expect(peticiones.length).toBe(1);
    peticiones[0].flush({ funcionalidades: { olas: true } });

    expect(primera).toBeTrue();
    expect(segunda).toBeTrue();
    expect(servicio.habilitada('olas')).toBeTrue();
    expect(servicio.habilitada('formularioPoda')).toBeFalse();

    servicio.asegurar().subscribe();
    http.expectNone('/api/config/funcionalidades');
  });

  it('si el backend falla deja todo apagado y vuelve a intentar la próxima vez', () => {
    servicio.asegurar().subscribe(f => expect(f.formularioPoda).toBeFalse());
    http.expectOne('/api/config/funcionalidades').flush('error', { status: 500, statusText: 'Error' });

    expect(servicio.cargadas()).toBeFalse();
    servicio.asegurar().subscribe();
    http.expectOne('/api/config/funcionalidades').flush({ funcionalidades: {} });
    expect(servicio.cargadas()).toBeTrue();
  });

  it('reiniciar olvida lo cargado', () => {
    servicio.asegurar().subscribe();
    http.expectOne('/api/config/funcionalidades').flush({ funcionalidades: { olas: true } });

    servicio.reiniciar();

    expect(servicio.habilitada('olas')).toBeFalse();
    expect(servicio.cargadas()).toBeFalse();
  });

  describe('funcionalidadGuard', () => {
    const ejecutar = (data: Record<string, unknown>) => {
      let resultado: unknown;
      TestBed.runInInjectionContext(() => {
        const salida = funcionalidadGuard({ data } as never, {} as never) as import('rxjs').Observable<unknown>;
        salida.subscribe(valor => (resultado = valor));
      });
      http.expectOne('/api/config/funcionalidades').flush({ funcionalidades: { olas: true, formularioPoda: false } });
      return resultado;
    };

    it('deja pasar cuando la funcionalidad requerida está encendida', () => {
      expect(ejecutar({ funcionalidad: 'olas' })).toBeTrue();
    });

    it('redirige al inicio cuando la requerida está apagada', () => {
      const resultado = ejecutar({ funcionalidad: 'aprobacionJefe' });
      expect(TestBed.inject(Router).serializeUrl(resultado as never)).toBe('/');
    });

    it('las pantallas del flujo nuevo exigen FormularioPoda apagado', () => {
      expect(ejecutar({ funcionalidadApagada: 'formularioPoda' })).toBeTrue();
    });
  });
});
