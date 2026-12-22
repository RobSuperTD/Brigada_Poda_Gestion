import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Seguimiento } from '../../../core/models/gestion.model';
import { ModalSeguimientoComponent } from './modal-seguimiento.component';

function seguimiento(cambios: Partial<Seguimiento> = {}): Seguimiento {
  return {
    id: 1,
    tipo: 'propuesta',
    idPropuesta: '7',
    titulo: 'Seguimiento a 30 días',
    descripcion: null,
    fechaProgramada: '2027-01-15T14:00:00.000Z',
    estado: 'programado',
    resultado: null,
    documentoResponsable: '20',
    nombreResponsable: 'Rafael Responsable',
    incluyeLider: true,
    origen: 'automatico',
    ...cambios
  };
}

describe('ModalSeguimientoComponent', () => {
  let fixture: ComponentFixture<ModalSeguimientoComponent>;

  const raiz = () => fixture.nativeElement as HTMLElement;
  const texto = () => raiz().querySelector('.modal')?.textContent ?? '';
  const botones = () => Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).map(b => b.textContent?.trim() ?? '');

  async function abrir(s: Seguimiento, soloLectura = false): Promise<void> {
    await TestBed.configureTestingModule({ imports: [ModalSeguimientoComponent] }).compileComponents();

    fixture = TestBed.createComponent(ModalSeguimientoComponent);
    fixture.componentRef.setInput('seguimiento', s);
    fixture.componentRef.setInput('soloLectura', soloLectura);
    fixture.detectChanges();
  }

  it('muestra el seguimiento, su propuesta y si involucra al líder', async () => {
    await abrir(seguimiento());

    expect(texto()).toContain('Seguimiento a 30 días');
    expect(texto()).toContain('#7');
    expect(texto()).toContain('Involucra al líder');
    expect(botones()).toContain('Marcar realizado');
  });

  it('la brigada puede resolver el seguimiento y deja la nota de resultado', async () => {
    await abrir(seguimiento());

    const resolver = jasmine.createSpy();
    fixture.componentInstance.resolver.subscribe(resolver);

    const marcar = Array.from(raiz().querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.includes('Marcar realizado'))!;
    marcar.click();
    fixture.detectChanges();

    const nota = raiz().querySelector<HTMLTextAreaElement>('#seg-modal-nota')!;
    nota.value = 'Se acordó el calendario';
    nota.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const confirmar = Array.from(raiz().querySelectorAll<HTMLButtonElement>('.modal-footer button')).find(b => b.textContent?.includes('Marcar realizado'))!;
    confirmar.click();

    expect(resolver).toHaveBeenCalledWith({ estado: 'realizado', resultado: 'Se acordó el calendario' });
  });

  it('el líder lo ve en solo lectura: sin acciones ni responsable', async () => {
    await abrir(seguimiento(), true);

    expect(botones()).toEqual(['Cerrar']);
    expect(texto()).not.toContain('Rafael Responsable');
    expect(raiz().querySelector('#seg-modal-nota')).toBeNull();
  });

  it('sin responsable, lo dice', async () => {
    await abrir(seguimiento({ documentoResponsable: null, nombreResponsable: null }));

    expect(texto()).toContain('Sin responsable');
  });
});
