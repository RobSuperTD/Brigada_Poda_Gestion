import { HttpErrorResponse } from '@angular/common/http';

import { extraerErrorApi, valorDetalle } from './error-api.util';

describe('extraerErrorApi', () => {
  it('devuelve el error generico cuando el error no es una respuesta HTTP', () => {
    const error = extraerErrorApi(new Error('fallo'));

    expect(error.codigo).toBe('ERROR_DESCONOCIDO');
  });

  it('lee el codigo y el mensaje del envoltorio de la API', () => {
    const respuesta = new HttpErrorResponse({
      status: 409,
      error: { error: { code: 'OLA_EN_CURSO', message: 'Ya existe una ola en curso.' } }
    });

    const error = extraerErrorApi(respuesta);

    expect(error.codigo).toBe('OLA_EN_CURSO');
    expect(error.mensaje).toBe('Ya existe una ola en curso.');
    expect(error.estado).toBe(409);
  });

  it('normaliza los detalles del envoltorio', () => {
    const respuesta = new HttpErrorResponse({
      status: 409,
      error: {
        error: {
          code: 'OLA_EN_CURSO',
          message: '...',
          details: [{ field: 'olaNombre', message: 'Ola 1' }]
        }
      }
    });

    const error = extraerErrorApi(respuesta);

    expect(error.detalles).toEqual([{ campo: 'olaNombre', mensaje: 'Ola 1' }]);
  });

  it('informa la falta de conexion cuando el estado es 0', () => {
    const error = extraerErrorApi(new HttpErrorResponse({ status: 0 }));

    expect(error.mensaje).toContain('conexi');
  });

  it('devuelve el codigo generico si el envoltorio no trae codigo', () => {
    const respuesta = new HttpErrorResponse({ status: 500, error: { error: { message: 'Fallo interno' } } });

    const error = extraerErrorApi(respuesta);

    expect(error.codigo).toBe('ERROR_DESCONOCIDO');
    expect(error.mensaje).toBe('Fallo interno');
  });
});

describe('valorDetalle', () => {
  it('devuelve el valor del detalle solicitado', () => {
    const error = extraerErrorApi(new HttpErrorResponse({
      status: 409,
      error: {
        error: {
          code: 'OLA_EN_CURSO',
          message: '...',
          details: [{ field: 'olaNombre', message: 'Ola Julio' }]
        }
      }
    }));

    expect(valorDetalle(error, 'olaNombre')).toBe('Ola Julio');
  });

  it('devuelve null cuando el detalle no existe', () => {
    const error = extraerErrorApi(new HttpErrorResponse({ status: 400 }));

    expect(valorDetalle(error, 'olaNombre')).toBeNull();
  });
});
