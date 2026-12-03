import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EventoPropuesta } from '../../../core/models/propuesta.model';
import { LineaTiempoComponent } from './linea-tiempo.component';

describe('LineaTiempoComponent', () => {
  let fixture: ComponentFixture<LineaTiempoComponent>;

  const evento: EventoPropuesta = {
    idEvento: 1,
    tipoEvento: 'clasificacion',
    tipoEventoLabel: 'Clasificación',
    descripcion: 'El Comité clasificó la propuesta.',
    fecha: '2026-12-03T12:00:00Z'
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LineaTiempoComponent] }).compileComponents();
    fixture = TestBed.createComponent(LineaTiempoComponent);
  });

  it('muestra un mensaje cuando no hay eventos', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Todavía no hay eventos');
  });

  it('muestra la etiqueta legible del tipo de evento', () => {
    fixture.componentRef.setInput('eventos', [evento]);
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent;

    expect(texto).toContain('Clasificación');
    expect(texto).toContain('El Comité clasificó la propuesta.');
  });

  it('usa el codigo del evento cuando no hay etiqueta', () => {
    fixture.componentRef.setInput('eventos', [{ ...evento, tipoEventoLabel: null }]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('clasificacion');
  });
});
