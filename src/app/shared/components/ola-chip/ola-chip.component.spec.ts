import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OlaChipComponent } from './ola-chip.component';

describe('OlaChipComponent', () => {
  let fixture: ComponentFixture<OlaChipComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [OlaChipComponent] }).compileComponents();
    fixture = TestBed.createComponent(OlaChipComponent);
  });

  it('muestra el nombre de la ola cuando existe', () => {
    fixture.componentRef.setInput('olaNombre', 'Ola de julio');
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('.ola-chip');

    expect(chip).toBeTruthy();
    expect(chip.textContent).toContain('Ola de julio');
  });

  it('indica cuando la propuesta no tiene ola asignada', () => {
    fixture.componentRef.setInput('olaNombre', null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.ola-chip')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Sin ola');
  });
});
