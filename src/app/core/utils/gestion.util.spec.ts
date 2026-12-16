import {
  CAMINOS_CONFIRMACION,
  CAMINOS_DECISION,
  OPCIONES_CAMINO,
  etiquetaCamino,
  etiquetaEstado,
  exigeImpacto
} from './gestion.util';

describe('gestion.util', () => {
  it('etiqueta estados y caminos conocidos y deja pasar los desconocidos', () => {
    expect(etiquetaEstado('en_revision')).toBe('En revisión');
    expect(etiquetaCamino('aclarar_procedimiento')).toBe('Aclarar procedimiento');
    expect(etiquetaCamino('otro')).toBe('otro');
    expect(etiquetaCamino(null)).toBe('—');
  });

  it('solo eliminar y simplificar exigen impacto para cerrar', () => {
    expect(['eliminar', 'simplificar'].every(exigeImpacto)).toBeTrue();
    expect(exigeImpacto('mantener')).toBeFalse();
    expect(exigeImpacto('aclarar_procedimiento')).toBeFalse();
    expect(exigeImpacto(null)).toBeFalse();
  });

  it('la confirmación no admite aclarar procedimiento', () => {
    expect(CAMINOS_DECISION).toContain('aclarar_procedimiento');
    expect(CAMINOS_CONFIRMACION).not.toContain('aclarar_procedimiento');
  });

  it('«Automatizar» ya no se ofrece en ninguna decisión', () => {
    expect(CAMINOS_DECISION as string[]).not.toContain('automatizar');
    expect(CAMINOS_CONFIRMACION as string[]).not.toContain('automatizar');
    expect(OPCIONES_CAMINO.map(o => o.valor)).not.toContain('automatizar');
  });

  it('la decisión de la brigada y la del líder ofrecen los cuatro valores', () => {
    expect(CAMINOS_DECISION).toEqual(['eliminar', 'simplificar', 'aclarar_procedimiento', 'mantener']);
    expect(CAMINOS_CONFIRMACION).toEqual(['eliminar', 'simplificar', 'mantener']);
  });
});
