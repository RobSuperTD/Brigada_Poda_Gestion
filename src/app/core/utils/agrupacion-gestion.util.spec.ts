import { PropuestaGestion } from '../models/gestion.model';
import { agruparGestion } from './agrupacion-gestion.util';

function fila(parcial: Partial<PropuestaGestion>): PropuestaGestion {
  return {
    id: 1, horasMes: 0, horasAno: 0, datosIncompletos: false, estado: 'nueva', sinGestionar: true,
    confirmacionPendiente: false, liderNoDisponible: false, proyectos: [], ...parcial
  };
}

describe('agruparGestion', () => {
  it('sin campo no agrupa', () => {
    expect(agruparGestion([fila({})], '')).toEqual([]);
  });

  it('agrupa por estado separando las que aún no se han gestionado', () => {
    const grupos = agruparGestion([
      fila({ id: 1 }),
      fila({ id: 2, estado: 'en_proceso', sinGestionar: false }),
      fila({ id: 3 })
    ], 'estado');

    expect(grupos.map(g => [g.etiqueta, g.filas.length])).toEqual([['Sin gestionar', 2], ['En proceso', 1]]);
  });

  it('agrupa por decisión final y deja un grupo para las que no tienen', () => {
    const grupos = agruparGestion([
      fila({ id: 1, decisionFinal: 'eliminar' }),
      fila({ id: 2 }),
      fila({ id: 3, decisionFinal: 'eliminar' })
    ], 'decisionfinal');

    expect(grupos.map(g => [g.etiqueta, g.filas.map(f => f.id)])).toEqual([['Eliminar', [1, 3]], ['Sin decisión final', [2]]]);
  });

  it('agrupa por líder y por responsable con su rótulo «Sin …»', () => {
    const lideres = agruparGestion([
      fila({ id: 1, lider: { documento: '800001', nombre: 'Líder Uno', confirmado: true } }),
      fila({ id: 2 })
    ], 'lider');
    expect(lideres.map(g => g.etiqueta)).toEqual(['Líder Uno', 'Sin líder']);

    const responsables = agruparGestion([fila({ id: 1, responsable: { documento: '700001', nombre: 'Miembro Uno' } }), fila({ id: 2 })], 'responsable');
    expect(responsables.map(g => g.etiqueta)).toEqual(['Miembro Uno', 'Sin responsable']);
  });
});
