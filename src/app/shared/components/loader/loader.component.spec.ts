import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LoaderComponent } from './loader.component';

describe('LoaderComponent', () => {
  let fixture: ComponentFixture<LoaderComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LoaderComponent] });
    fixture = TestBed.createComponent(LoaderComponent);
  });

  const host = () => fixture.nativeElement as HTMLElement;

  it('es un único aro y por defecto mide «md»', () => {
    fixture.detectChanges();

    expect(host().querySelectorAll('.loader-aro').length).toBe(1);
    expect(host().classList).toContain('loader-md');
    expect(host().getAttribute('role')).toBe('status');
  });

  it('solo cambia el tamaño entre usos', () => {
    for (const tamano of ['xs', 'sm', 'md', 'lg'] as const) {
      fixture.componentRef.setInput('tamano', tamano);
      fixture.detectChanges();

      expect(host().classList).toContain(`loader-${tamano}`);
      expect(host().querySelectorAll('.loader-aro').length).toBe(1);
    }
  });

  it('muestra el texto si se indica y, si no, lo deja solo para lectores de pantalla', () => {
    fixture.detectChanges();
    expect(host().querySelector('.loader-texto')).toBeNull();
    expect(host().querySelector('.visually-hidden')?.textContent).toContain('Cargando');

    fixture.componentRef.setInput('texto', 'Guardando…');
    fixture.detectChanges();
    expect(host().querySelector('.loader-texto')?.textContent).toContain('Guardando…');
  });

  it('se puede centrar o superponer', () => {
    fixture.componentRef.setInput('centrado', true);
    fixture.componentRef.setInput('superpuesto', true);
    fixture.detectChanges();

    expect(host().classList).toContain('loader-centrado');
    expect(host().classList).toContain('loader-superpuesto');
  });
});
