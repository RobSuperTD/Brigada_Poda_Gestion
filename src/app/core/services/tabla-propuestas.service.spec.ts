import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { TablaPropuestasService } from './tabla-propuestas.service';

describe('TablaPropuestasService', () => {
  let servicio: TablaPropuestasService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TablaPropuestasService, provideHttpClient(), provideHttpClientTesting()]
    });

    servicio = TestBed.inject(TablaPropuestasService);
  });

  it('acumula las opciones de un filtro de catálogo múltiple', () => {
    servicio.aplicarFiltro('estado', 'nueva');
    servicio.aplicarFiltro('estado', 'revisada');

    expect(servicio.estadosSel()).toEqual(['nueva', 'revisada']);
  });

  it('quita la opción si ya estaba activa', () => {
    servicio.aplicarFiltro('estado', 'nueva');
    servicio.aplicarFiltro('estado', 'nueva');

    expect(servicio.estadosSel()).toEqual([]);
  });

  it('quita todas las opciones cuando el filtro llega con valor nulo', () => {
    servicio.aplicarFiltro('caminoDecidido', 'automatizar');
    servicio.aplicarFiltro('caminoDecidido', 'eliminar');

    servicio.aplicarFiltro('caminoDecidido', null);

    expect(servicio.caminosDecididosSel()).toEqual([]);
  });

  it('acumula las olas seleccionadas', () => {
    servicio.aplicarFiltro('olaId', 3);
    servicio.aplicarFiltro('olaId', 7);

    expect(servicio.olasSel()).toEqual([3, 7]);
  });

  it('envía al backend los filtros multiples como listas', () => {
    servicio.aplicarFiltro('estado', 'nueva');
    servicio.aplicarFiltro('estado', 'cerrada');
    servicio.aplicarFiltro('olaId', 3);

    const filtro = servicio.construirFiltro('backlog', 1, 15);

    expect(filtro.estado).toEqual(['nueva', 'cerrada']);
    expect(filtro.olaIds).toEqual([3]);
    expect(filtro.pageSize).toBe(15);
  });

  it('omite los filtros multiples vacíos', () => {
    const filtro = servicio.construirFiltro('mio', 1, 15);

    expect(filtro.estado).toBeNull();
    expect(filtro.caminoSugerido).toBeNull();
    expect(filtro.caminoDecidido).toBeNull();
    expect(filtro.proceso).toBeNull();
    expect(filtro.olaIds).toBeNull();
  });

  it('acumula los responsables seleccionados', () => {
    servicio.aplicarFiltro('responsable', '3');
    servicio.aplicarFiltro('responsable', '5');

    expect(servicio.responsablesSel()).toEqual(['3', '5']);
  });

  it('acumula los grupos de duplicados seleccionados', () => {
    servicio.aplicarFiltro('grupoDuplicadoId', 1);
    servicio.aplicarFiltro('grupoDuplicadoId', 2);

    expect(servicio.gruposDuplicadoSel()).toEqual([1, 2]);
  });

  it('envía al backend el filtro de solo mis responsables', () => {
    servicio.soloMiResponsable.set(true);

    const filtro = servicio.construirFiltro('backlog', 1, 15);

    expect(filtro.soloMiResponsable).toBeTrue();
  });

  it('limpia filtros, orden, agrupación y búsqueda', () => {
    servicio.aplicarFiltro('estado', 'nueva');
    servicio.aplicarOrden('horas', 'desc');
    servicio.agruparPor.set('ola');
    servicio.busqueda.set('algo');

    servicio.limpiarTodo();

    expect(servicio.estadosSel()).toEqual([]);
    expect(servicio.orden()).toBe('fecha');
    expect(servicio.direccion()).toBeNull();
    expect(servicio.agruparPor()).toBe('');
    expect(servicio.busqueda()).toBe('');
  });

  it('limpia los filtros de responsable, grupo de duplicados y solo mis responsables', () => {
    servicio.aplicarFiltro('responsable', '3');
    servicio.aplicarFiltro('grupoDuplicadoId', 1);
    servicio.soloMiResponsable.set(true);

    servicio.limpiarTodo();

    expect(servicio.responsablesSel()).toEqual([]);
    expect(servicio.gruposDuplicadoSel()).toEqual([]);
    expect(servicio.soloMiResponsable()).toBeFalse();
  });
});
