import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { PersonaActiva } from '../../../core/models/gestion.model';
import { OpcionPersona, SelectorPersonaComponent } from './selector-persona.component';

@Component({
  imports: [SelectorPersonaComponent],
  template: `<app-selector-persona [opciones]="opciones" placeholder="Elegir miembro…"
                                   (seleccionada)="elegida = $event" (limpiada)="limpiadas = limpiadas + 1" />`
})
class AnfitrionComponent {
  opciones: OpcionPersona[] = [
    { documento: '1', nombre: 'Ángela Brigada Uno', cargo: 'ANALISTA' },
    { documento: '2', nombre: 'Brigada Dos', cargo: 'JEFE', area: 'PLANEACIÓN' },
    { documento: '3', nombre: 'Brigada Tres' }
  ];
  elegida: PersonaActiva | null = null;
  limpiadas = 0;
}

describe('SelectorPersonaComponent con la lista ya poblada', () => {
  let fixture: ComponentFixture<AnfitrionComponent>;
  let campo: HTMLInputElement;

  const opciones = () => Array.from(document.querySelectorAll('[role="option"]')).map(o => o.textContent ?? '');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnfitrionComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    fixture = TestBed.createComponent(AnfitrionComponent);
    fixture.detectChanges();
    campo = fixture.nativeElement.querySelector('input');
  });

  afterEach(() => {
    fixture.destroy();
    document.querySelectorAll('.cdk-overlay-container').forEach(c => (c.innerHTML = ''));
  });

  const escribir = (texto: string) => {
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  it('al hacer clic despliega todas las opciones, sin escribir nada', () => {
    campo.click();
    fixture.detectChanges();

    expect(opciones().length).toBe(3);
    expect(opciones()[0]).toContain('Ángela Brigada Uno');
    expect(opciones()[0]).toContain('ANALISTA');
  });

  it('filtra mientras se escribe, sin distinguir mayúsculas ni tildes, también por cargo o área', () => {
    campo.click();
    escribir('angela');
    expect(opciones().length).toBe(1);

    escribir('PLANEACION');
    expect(opciones().length).toBe(1);
    expect(opciones()[0]).toContain('Brigada Dos');

    escribir('zzz');
    expect(document.querySelector('.opciones')?.textContent).toContain('Sin coincidencias');
  });

  it('al elegir una opción la emite y deja su nombre en el campo', async () => {
    campo.click();
    fixture.detectChanges();

    (document.querySelectorAll('[role="option"]')[1] as HTMLElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.elegida?.documento).toBe('2');
    expect(campo.value).toBe('Brigada Dos');
  });

  it('al vaciar el campo después de elegir avisa que se limpió; al volver a entrar muestra todas las opciones', () => {
    campo.click();
    (document.querySelectorAll('[role="option"]')[0] as HTMLElement).click();
    fixture.detectChanges();

    escribir('');
    expect(fixture.componentInstance.limpiadas).toBe(1);

    campo.click();
    fixture.detectChanges();
    expect(opciones().length).toBe(3);
  });
});
