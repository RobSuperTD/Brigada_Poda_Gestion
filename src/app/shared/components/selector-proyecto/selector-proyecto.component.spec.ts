import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Proyecto } from '../../../core/models/gestion.model';
import { SelectorProyectoComponent } from './selector-proyecto.component';

@Component({
  imports: [SelectorProyectoComponent],
  template: `<app-selector-proyecto [proyectos]="proyectos" [actual]="actual" [permitirNinguno]="permitirNinguno"
                                    (seleccionado)="elegido = $event" />`
})
class AnfitrionComponent {
  proyectos: Proyecto[] = [
    { id: 1, nombre: 'Taller semanal', idTipoProyecto: 1, tipo: 'brigada', tipoEtiqueta: 'Brigada', nombreLider: 'Ana Líder', activo: true, propuestas: 0 },
    { id: 2, nombre: 'Macro Ahorro', idTipoProyecto: 2, tipo: 'organizacional', tipoEtiqueta: 'Organizacional', activo: true, propuestas: 3 }
  ];
  actual: number | null = null;
  permitirNinguno = true;
  elegido: Proyecto | null | undefined = undefined;
}

describe('SelectorProyectoComponent', () => {
  let fixture: ComponentFixture<AnfitrionComponent>;
  let campo: HTMLInputElement;

  const opciones = () => Array.from(document.querySelectorAll('[role="option"]')).map(o => o.textContent ?? '');

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AnfitrionComponent] });
    fixture = TestBed.createComponent(AnfitrionComponent);
    fixture.detectChanges();
    campo = fixture.nativeElement.querySelector('input');
  });

  afterEach(() => {
    fixture.destroy();
    document.querySelectorAll('.cdk-overlay-container').forEach(c => (c.innerHTML = ''));
  });

  it('sin proyecto asociado el campo dice «Sin proyecto»', async () => {
    await fixture.whenStable();
    expect(campo.value).toBe('Sin proyecto');
  });

  it('muestra el proyecto asociado como valor del campo', async () => {
    fixture.componentInstance.actual = 2;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(campo.value).toBe('Macro Ahorro');
  });

  it('cada opción muestra el nombre y, en otra línea, el tipo y el líder', () => {
    campo.click();
    fixture.detectChanges();

    expect(opciones().length).toBe(3);                 // «Sin proyecto» + los dos proyectos
    const taller = document.querySelectorAll('[role="option"]')[1];
    expect(taller.querySelectorAll('div').length).toBe(2);
    expect(taller.textContent).toContain('Taller semanal');
    expect(taller.textContent).toContain('Brigada · Líder: Ana Líder');
    expect(opciones()[2]).toContain('Sin líder');
  });

  it('filtra al escribir y emite el proyecto elegido', () => {
    campo.value = 'macro';
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(opciones().length).toBe(1);

    (document.querySelector('[role="option"]') as HTMLElement).click();

    expect(fixture.componentInstance.elegido?.id).toBe(2);
  });

  it('«Sin proyecto» emite null, y se puede ocultar esa opción', () => {
    campo.click();
    fixture.detectChanges();
    (document.querySelector('[role="option"]') as HTMLElement).click();
    expect(fixture.componentInstance.elegido).toBeNull();

    fixture.componentInstance.permitirNinguno = false;
    fixture.detectChanges();
    campo.click();
    fixture.detectChanges();
    expect(opciones().length).toBe(2);
  });
});
