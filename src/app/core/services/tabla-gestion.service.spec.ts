import { TablaGestionService } from './tabla-gestion.service';

describe('TablaGestionService', () => {
  let tabla: TablaGestionService;

  beforeEach(() => {
    tabla = new TablaGestionService();
  });

  it('los filtros de catálogo son múltiples: agregan, quitan y limpian', () => {
    tabla.aplicarFiltro('estado', 'nueva');
    tabla.aplicarFiltro('estado', 'cerrada');
    expect(tabla.estadosSel()).toEqual(['nueva', 'cerrada']);

    tabla.aplicarFiltro('estado', 'nueva');
    expect(tabla.estadosSel()).toEqual(['cerrada']);

    tabla.aplicarFiltro('estado', null);
    expect(tabla.estadosSel()).toEqual([]);
  });

  it('el filtro de proyectos guarda ids numéricos', () => {
    tabla.aplicarFiltro('proyecto', '12');
    expect(tabla.proyectosSel()).toEqual([12]);
  });

  it('quitar el orden de una columna vuelve al orden por fecha', () => {
    tabla.aplicarOrden('estado', 'asc');
    expect(tabla.orden()).toBe('estado');
    expect(tabla.direccion()).toBe('asc');

    tabla.aplicarOrden('estado', null);
    expect(tabla.orden()).toBe('fecha');
    expect(tabla.direccion()).toBeNull();
  });

  it('construye el filtro del backend solo con lo que está activo', () => {
    tabla.aplicarFiltro('decisionFinal', 'eliminar');
    tabla.aplicarRangoHoras({ min: 5, max: null });
    tabla.aplicarRangoFechas({ desde: '2026-11-01', hasta: '' });
    tabla.busqueda.set('caja');

    const filtro = tabla.construirFiltro('backlog', 2, 15);

    expect(filtro).toEqual(jasmine.objectContaining({
      alcance: 'backlog', page: 2, pageSize: 15, busqueda: 'caja', decisionFinal: ['eliminar'],
      horasMesMin: 5, desde: '2026-11-01', orden: 'fecha'
    }));
    expect(filtro.estado).toBeUndefined();
    expect(filtro.horasMesMax).toBeUndefined();
    expect(filtro.hasta).toBeUndefined();
  });

  it('«solo mis responsables» filtra por el documento del usuario en sesión', () => {
    tabla.aplicarFiltro('responsable', '700002');
    tabla.soloMisResponsables.set(true);

    expect(tabla.construirFiltro('backlog', 1, 15, '700001').responsable).toEqual(['700001']);

    tabla.soloMisResponsables.set(false);
    expect(tabla.construirFiltro('backlog', 1, 15, '700001').responsable).toEqual(['700002']);
  });

  it('limpiarTodo restablece filtros, orden, agrupación y búsqueda', () => {
    tabla.aplicarFiltro('estado', 'nueva');
    tabla.aplicarOrden('horasmes', 'desc');
    tabla.agruparPor.set('estado');
    tabla.busqueda.set('x');

    tabla.limpiarTodo();

    expect(tabla.estadosSel()).toEqual([]);
    expect(tabla.orden()).toBe('fecha');
    expect(tabla.agruparPor()).toBe('');
    expect(tabla.busqueda()).toBe('');
  });
});
