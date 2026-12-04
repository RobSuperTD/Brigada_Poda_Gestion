import { Propuesta } from '../models/propuesta.model';
import { agruparFilas } from './agrupacion-tabla.util';

function propuesta(overrides: Partial<Propuesta>): Propuesta {
  return {
    idPropuesta: 1,
    actividadProceso: 'Actividad',
    quePasa: 'Detalle',
    horasMesTotal: 10,
    horasAnoTotal: 120,
    estadoPropuesta: 'nueva',
    requiereAprobacion: false,
    datosIncompletos: false,
    fechaCreacion: '2026-12-03T00:00:00Z',
    herramientas: [],
    afectaciones: [],
    categorias: [],
    ...overrides
  };
}

describe('agruparFilas', () => {
  it('devuelve una lista vacía si no hay campo de agrupación', () => {
    const filas = [propuesta({ idPropuesta: 1 })];

    expect(agruparFilas(filas, '')).toEqual([]);
  });

  it('agrupa por estado usando la etiqueta legible', () => {
    const filas = [
      propuesta({ idPropuesta: 1, estadoPropuesta: 'nueva', estadoPropuestaLabel: 'Nueva' }),
      propuesta({ idPropuesta: 2, estadoPropuesta: 'nueva', estadoPropuestaLabel: 'Nueva' }),
      propuesta({ idPropuesta: 3, estadoPropuesta: 'cerrada', estadoPropuestaLabel: 'Cerrada' })
    ];

    const grupos = agruparFilas(filas, 'estado');

    expect(grupos.length).toBe(2);
    expect(grupos[0].clave).toBe('nueva');
    expect(grupos[0].etiqueta).toBe('Nueva');
    expect(grupos[0].filas.length).toBe(2);
    expect(grupos[1].filas.length).toBe(1);
  });

  it('agrupa por ola y usa «Sin ola» cuando no tiene', () => {
    const filas = [
      propuesta({ idPropuesta: 1, olaId: 3, olaNombre: 'Ola de diciembre' }),
      propuesta({ idPropuesta: 2, olaId: null, olaNombre: null })
    ];

    const grupos = agruparFilas(filas, 'ola');

    expect(grupos.length).toBe(2);
    expect(grupos.find(g => g.clave === '3')?.etiqueta).toBe('Ola de diciembre');
    expect(grupos.find(g => g.clave === '')?.etiqueta).toBe('Sin ola');
  });

  it('agrupa por camino sugerido y decidido', () => {
    const filas = [
      propuesta({ idPropuesta: 1, caminoSugerido: 'automatizar', caminoSugeridoLabel: 'Automatizar' }),
      propuesta({ idPropuesta: 2, caminoSugerido: 'automatizar', caminoSugeridoLabel: 'Automatizar' }),
      propuesta({ idPropuesta: 3, caminoDecidido: 'eliminar', caminoDecididoLabel: 'Eliminar' })
    ];

    const sugeridos = agruparFilas(filas, 'caminosugerido');
    const decididos = agruparFilas(filas, 'caminodecidido');

    expect(sugeridos.find(g => g.clave === 'automatizar')?.filas.length).toBe(2);
    expect(sugeridos.find(g => g.clave === '')?.etiqueta).toBe('Sin camino sugerido');
    expect(decididos.find(g => g.clave === 'eliminar')?.filas.length).toBe(1);
    expect(decididos.find(g => g.clave === '')?.etiqueta).toBe('Sin camino decidido');
  });

  it('agrupa por responsable', () => {
    const filas = [
      propuesta({ idPropuesta: 1, responsable: 'Brigada Sintética Ocho' }),
      propuesta({ idPropuesta: 2, responsable: 'Brigada Sintética Ocho' }),
      propuesta({ idPropuesta: 3, responsable: 'Brigada Sintética Dos' }),
      propuesta({ idPropuesta: 4, responsable: null })
    ];

    const grupos = agruparFilas(filas, 'responsable');

    expect(grupos.length).toBe(3);
    expect(grupos.find(g => g.clave === 'Brigada Sintética Ocho')?.filas.length).toBe(2);
    expect(grupos.find(g => g.clave === '')?.etiqueta).toBe('Sin responsable');
  });

  it('conserva el orden de la tabla dentro de cada grupo', () => {
    const filas = [
      propuesta({ idPropuesta: 1, estadoPropuesta: 'nueva' }),
      propuesta({ idPropuesta: 2, estadoPropuesta: 'cerrada' }),
      propuesta({ idPropuesta: 3, estadoPropuesta: 'nueva' })
    ];

    const grupos = agruparFilas(filas, 'estado');
    const nuevas = grupos.find(g => g.clave === 'nueva');

    expect(nuevas?.filas.map(p => p.idPropuesta)).toEqual([1, 3]);
  });
});
