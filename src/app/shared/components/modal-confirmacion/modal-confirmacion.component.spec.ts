import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ModalConfirmacionComponent } from './modal-confirmacion.component';

@Component({
  imports: [ModalConfirmacionComponent],
  template: `
    <app-modal-confirmacion titulo="Cerrar la propuesta" mensaje="¿Cerrar la propuesta #5?" textoConfirmar="Cerrar propuesta"
                            [peligro]="peligro" [guardando]="guardando" (confirmar)="confirmadas = confirmadas + 1" (cancelar)="canceladas = canceladas + 1">
      <ul><li>Se avisa por Slack.</li></ul>
    </app-modal-confirmacion>`
})
class AnfitrionComponent {
  peligro = false;
  guardando = false;
  confirmadas = 0;
  canceladas = 0;
}

describe('ModalConfirmacionComponent', () => {
  let fixture: ComponentFixture<AnfitrionComponent>;
  const raiz = () => fixture.nativeElement as HTMLElement;
  const botones = () => Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button'));

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AnfitrionComponent] });
    fixture = TestBed.createComponent(AnfitrionComponent);
    fixture.detectChanges();
  });

  it('muestra el título, la pregunta y el detalle proyectado', () => {
    expect(raiz().querySelector('.modal-title')?.textContent).toContain('Cerrar la propuesta');
    expect(raiz().querySelector('.modal-body')?.textContent).toContain('¿Cerrar la propuesta #5?');
    expect(raiz().querySelector('.modal-body li')?.textContent).toContain('Se avisa por Slack.');
  });

  it('confirma y cancela con sus botones, y la «x» o el fondo también cancelan', () => {
    const [cancelar, confirmar] = botones();
    expect(confirmar.textContent).toContain('Cerrar propuesta');

    confirmar.click();
    cancelar.click();
    raiz().querySelector<HTMLButtonElement>('.btn-close')!.click();
    raiz().querySelector<HTMLElement>('.modal')!.click();

    expect(fixture.componentInstance.confirmadas).toBe(1);
    expect(fixture.componentInstance.canceladas).toBe(3);
  });

  it('con una operación en curso no se puede cancelar ni cerrar', () => {
    fixture.componentInstance.guardando = true;
    fixture.detectChanges();

    botones().forEach(b => expect(b.disabled).toBeTrue());
    raiz().querySelector<HTMLElement>('.modal')!.click();

    expect(fixture.componentInstance.canceladas).toBe(0);
  });

  it('una acción peligrosa pinta el botón de confirmar en rojo', () => {
    fixture.componentInstance.peligro = true;
    fixture.detectChanges();

    expect(botones()[1].classList).toContain('btn-danger');
  });
});
