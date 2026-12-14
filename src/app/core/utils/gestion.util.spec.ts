import { CAMINOS_CONFIRMACION, CAMINOS_DECISION, etiquetaCamino, etiquetaEstado, exigeImpacto } from './gestion.util';

describe('gestion.util', () => {
  it('etiqueta estados y caminos conocidos y deja pasar los desconocidos', () => {
    expect(etiquetaEstado('en_revision')).toBe('En revisión');
    expect(etiquetaCamino('aclarar_procedimiento')).toBe('Aclarar procedimiento');
    expect(etiquetaCamino('otro')).toBe('otro');
    expect(etiquetaCamino(null)).toBe('—');
  });

  it('solo eliminar, simplificar y automatizar exigen impacto para cerrar', () => {
    expect(['eliminar', 'simplificar', 'automatizar'].every(exigeImpacto)).toBeTrue();
    expect(exigeImpacto('mantener')).toBeFalse();
    expect(exigeImpacto(null)).toBeFalse();
  });

  it('la confirmación no admite aclarar procedimiento', () => {
    expect(CAMINOS_DECISION).toContain('aclarar_procedimiento');
    expect(CAMINOS_CONFIRMACION).not.toContain('aclarar_procedimiento');
  });
});
