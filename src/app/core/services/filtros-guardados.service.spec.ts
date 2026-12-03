import { TestBed } from '@angular/core/testing';

import { FiltrosGuardadosService } from './filtros-guardados.service';

describe('FiltrosGuardadosService', () => {
  let servicio: FiltrosGuardadosService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(FiltrosGuardadosService);
  });

  afterEach(() => localStorage.clear());

  it('empieza sin filtros guardados', () => {
    expect(servicio.guardados()).toEqual([]);
  });

  it('guarda un filtro con nombre y lo expone en la senal', () => {
    const registro = servicio.guardar('Pendientes de alta', 'backlog', { criticidad: 'alta' });

    expect(registro.nombre).toBe('Pendientes de alta');
    expect(servicio.guardados().length).toBe(1);
    expect(servicio.guardados()[0].filtros['criticidad']).toBe('alta');
  });

  it('descarta los valores vacios al guardar', () => {
    servicio.guardar('Limpio', 'backlog', { busqueda: '', criticidad: 'alta' });

    const filtros = servicio.guardados()[0].filtros;

    expect(Object.keys(filtros).length).toBe(1);
    expect(filtros['criticidad']).toBe('alta');
  });

  it('no permite guardar un filtro sin nombre', () => {
    expect(() => servicio.guardar('   ', 'backlog', {})).toThrow();
  });

  it('elimina un filtro guardado', () => {
    const registro = servicio.guardar('Temporal', 'backlog', {});

    servicio.eliminar(registro.id);

    expect(servicio.guardados()).toEqual([]);
  });

  it('renombra un filtro guardado', () => {
    const registro = servicio.guardar('Viejo', 'backlog', {});

    servicio.renombrar(registro.id, 'Nuevo');

    expect(servicio.guardados()[0].nombre).toBe('Nuevo');
  });

  it('filtra los guardados por alcance', () => {
    servicio.guardar('Del backlog', 'backlog', {});
    servicio.guardar('Mias', 'mio', {});

    expect(servicio.porAlcance('backlog').length).toBe(1);
    expect(servicio.porAlcance('mio')[0].nombre).toBe('Mias');
  });

  it('persiste los filtros en el almacenamiento local', () => {
    servicio.guardar('Persistido', 'backlog', { criticidad: 'alta' });

    const crudo = localStorage.getItem('brigada-filtros-guardados');

    expect(crudo).toContain('Persistido');
  });

  it('ignora un contenido corrupto del almacenamiento local', () => {
    localStorage.setItem('brigada-filtros-guardados', '{no es json');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const nuevo = TestBed.inject(FiltrosGuardadosService);

    expect(nuevo.guardados()).toEqual([]);
  });
});
