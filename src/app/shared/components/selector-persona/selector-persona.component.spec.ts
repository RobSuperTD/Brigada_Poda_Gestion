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

  it('filtra también por cédula', () => {
    campo.click();
    escribir('3');

    expect(opciones().length).toBe(1);
    expect(opciones()[0]).toContain('Brigada Tres');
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

@Component({
  imports: [SelectorPersonaComponent],
  template: `<app-selector-persona #selector [opciones]="opciones" [actual]="actual" [deshabilitado]="bloqueado"
                                   (seleccionada)="elegida = $event" />`
})
class AnfitrionConActualComponent {
  opciones: OpcionPersona[] = [
    { documento: '1', nombre: 'Ángela Brigada Uno' },
    { documento: '2', nombre: 'Brigada Dos' }
  ];
  actual: { documento: string; nombre: string } | null = { documento: '2', nombre: 'Brigada Dos' };
  bloqueado = false;
  elegida: PersonaActiva | null = null;
}

describe('SelectorPersonaComponent con la persona asignada', () => {
  let fixture: ComponentFixture<AnfitrionConActualComponent>;
  let campo: HTMLInputElement;

  const opciones = () => Array.from(document.querySelectorAll('[role="option"]')).map(o => o.textContent ?? '');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnfitrionConActualComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    fixture = TestBed.createComponent(AnfitrionConActualComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    campo = fixture.nativeElement.querySelector('input');
  });

  afterEach(() => {
    fixture.destroy();
    document.querySelectorAll('.cdk-overlay-container').forEach(c => (c.innerHTML = ''));
  });

  it('muestra a la persona asignada como valor del campo y, al abrirlo, ofrece todas las opciones', () => {
    expect(campo.value).toBe('Brigada Dos');

    campo.click();
    fixture.detectChanges();

    expect(opciones().length).toBe(2);
  });

  it('cuando cambia la persona asignada, el campo la refleja', async () => {
    fixture.componentInstance.actual = { documento: '1', nombre: 'Ángela Brigada Uno' };
    fixture.detectChanges();
    await fixture.whenStable();

    expect(campo.value).toBe('Ángela Brigada Uno');
  });

  it('puede quedar bloqueado (solo lectura)', async () => {
    fixture.componentInstance.bloqueado = true;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(campo.disabled).toBeTrue();
    expect(campo.value).toBe('Brigada Dos');
  });

  it('«restablecer» devuelve el campo a la persona asignada después de elegir otra', async () => {
    campo.click();
    fixture.detectChanges();
    (document.querySelectorAll('[role="option"]')[0] as HTMLElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(campo.value).toBe('Ángela Brigada Uno');

    const selector = fixture.debugElement.children[0].componentInstance as SelectorPersonaComponent;
    selector.restablecer();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(campo.value).toBe('Brigada Dos');
  });
});

@Component({
  imports: [SelectorPersonaComponent],
  template: `<app-selector-persona [opciones]="opciones" placeholder="Buscar un líder…"
                                   (seleccionada)="elegida = $event" />`
})
class AnfitrionConLideresComponent {
  /** La lista de líderes llega completa (unas 150 personas) y se filtra en el navegador. */
  opciones: OpcionPersona[] = Array.from({ length: 150 }, (_, i) => ({
    documento: String(1000 + i),
    nombre: `Líder ${i}`,
    cargo: i % 2 === 0 ? 'JEFE' : 'ANALISTA',
    area: i % 3 === 0 ? 'PRODUCCION' : 'PLANEACIÓN',
    subarea: null,
    tieneCorreo: i !== 7
  }));
  elegida: PersonaActiva | null = null;
}

describe('SelectorPersonaComponent con la lista de líderes', () => {
  let fixture: ComponentFixture<AnfitrionConLideresComponent>;
  let campo: HTMLInputElement;

  const opciones = () => Array.from(document.querySelectorAll('[role="option"]')).map(o => o.textContent ?? '');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnfitrionConLideresComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    fixture = TestBed.createComponent(AnfitrionConLideresComponent);
    fixture.detectChanges();
    await fixture.whenStable();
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

  it('ofrece todos los líderes al desplegar la lista', () => {
    campo.click();
    fixture.detectChanges();

    expect(opciones().length).toBe(150);
  });

  it('filtra en el navegador por cargo, área o cédula', () => {
    campo.click();

    escribir('JEFE');
    expect(opciones().length).toBe(75);

    escribir('PRODUCCION');
    expect(opciones().length).toBe(50);

    escribir('1007');
    expect(opciones().length).toBe(1);
    expect(opciones()[0]).toContain('Líder 7');
  });

  it('avisa cuando el líder no tiene correo', () => {
    campo.click();
    escribir('1007');

    expect(opciones()[0]).toContain('sin correo');
  });
});
