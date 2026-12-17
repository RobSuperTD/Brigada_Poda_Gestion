import {
  CAMINOS_CONFIRMACION,
  CAMINOS_DECISION,
  ETIQUETAS_ESTADO,
  OPCIONES_CAMINO,
  OPCIONES_ESTADO,
  estimacionValida,
  etiquetaCamino,
  etiquetaEstado,
  impactoValido,
  justificacionValida,
  textoEstimacionCoste,
  totalHorasCoste
} from './gestion.util';

describe('gestion.util', () => {
  it('etiqueta estados y caminos conocidos y deja pasar los desconocidos', () => {
    expect(etiquetaEstado('en_revision')).toBe('En revisión');
    expect(etiquetaEstado('en_proceso')).toBe('En proceso');
    expect(etiquetaEstado('en_seguimiento')).toBe('En seguimiento');
    expect(etiquetaCamino('aclarar_procedimiento')).toBe('Aclarar procedimiento');
    expect(etiquetaCamino('otro')).toBe('otro');
    expect(etiquetaCamino(null)).toBe('—');
  });

  it('los estados van en el orden del flujo: nueva, revisión, proceso, seguimiento y cerrada', () => {
    expect(Object.keys(ETIQUETAS_ESTADO)).toEqual(['nueva', 'en_revision', 'en_proceso', 'en_seguimiento', 'cerrada']);
    expect(OPCIONES_ESTADO.map(o => o.valor)).toEqual(['nueva', 'en_revision', 'en_proceso', 'en_seguimiento', 'cerrada']);
    expect(OPCIONES_ESTADO.map(o => o.etiqueta)).toContain('En seguimiento');
  });

  it('el impacto y cierre se exige siempre, con cualquier decisión final', () => {
    expect(impactoValido(3, 12.5)).toBeTrue();
    expect(impactoValido(0, 12.5)).toBeFalse();
    expect(impactoValido(3.5, 12.5)).toBeFalse();
    expect(impactoValido(3, 0)).toBeFalse();
    expect(impactoValido(null, 12.5)).toBeFalse();
    expect(impactoValido(3, null)).toBeFalse();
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

  it('la justificación del líder va de 10 a 2 000 caracteres', () => {
    expect(justificacionValida('Suficientemente larga')).toBeTrue();
    expect(justificacionValida('Corta')).toBeFalse();
    expect(justificacionValida('a'.repeat(10))).toBeTrue();
    expect(justificacionValida('a'.repeat(9))).toBeFalse();
    expect(justificacionValida('a'.repeat(2000))).toBeTrue();
    expect(justificacionValida('a'.repeat(2001))).toBeFalse();
    expect(justificacionValida(null)).toBeFalse();
  });

  it('la estimación exige personas enteras mayores que 0 y horas al mes por persona mayores que 0', () => {
    expect(estimacionValida(3, 12.5)).toBeTrue();
    expect(estimacionValida(0, 12.5)).toBeFalse();
    expect(estimacionValida(3.5, 12.5)).toBeFalse();
    expect(estimacionValida(3, 0)).toBeFalse();
    expect(estimacionValida(null, 12.5)).toBeFalse();
  });

  it('la estimación de coste laboral se muestra con su total', () => {
    expect(totalHorasCoste({ personas: 3, horasMes: 12.5 })).toBe(37.5);
    expect(totalHorasCoste({ personas: 0, horasMes: 12.5 })).toBeNull();
    expect(totalHorasCoste(null)).toBeNull();

    expect(textoEstimacionCoste({ personas: 3, horasMes: 12.5 })).toBe('3 persona(s) × 12.5 h/mes por persona = 37.5 h/mes en total');
    expect(textoEstimacionCoste(null)).toBe('—');
  });
});
