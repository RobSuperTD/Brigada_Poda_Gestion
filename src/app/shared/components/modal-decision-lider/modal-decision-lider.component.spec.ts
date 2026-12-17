import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  DecisionLiderPayload,
  EstimacionCosteLaboral,
  OrigenLider,
  PersonaActiva,
  RechazoAsignacionPayload
} from '../../../core/models/gestion.model';
import { PerfilService } from '../../../core/services/perfil.service';
import { ModalDecisionLiderComponent } from './modal-decision-lider.component';

@Component({
  imports: [ModalDecisionLiderComponent],
  template: `<app-modal-decision-lider [idPropuesta]="7" [lideres]="lideres" [origenLider]="origen"
                                    [decisionPrevia]="decisionPrevia" [justificacionPrevia]="justificacionPrevia"
                                    [estimacionPrevia]="estimacionPrevia" [guardando]="guardando"
                                    (guardar)="guardado = $event" (rechazar)="rechazado = $event"
                                    (cerrar)="cerrado = true" />`
})
class AnfitrionComponent {
  origen: OrigenLider | null = 'jerarquia';
  lideres: PersonaActiva[] = [
    { documento: '10', nombre: 'Lina Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true },
    { documento: '11', nombre: 'Óscar Líder', cargo: 'ANALISTA', area: 'PLANEACIÓN', subarea: null, tieneCorreo: false },
    { documento: '99', nombre: 'Yo Líder', cargo: 'JEFE', area: 'PRODUCCION', subarea: null, tieneCorreo: true }
  ];
  decisionPrevia: string | null = null;
  justificacionPrevia: string | null = null;
  estimacionPrevia: EstimacionCosteLaboral | null = null;
  guardando = false;

  guardado: DecisionLiderPayload | null = null;
  rechazado: RechazoAsignacionPayload | null = null;
  cerrado = false;
}

describe('ModalDecisionLiderComponent', () => {
  let fixture: ComponentFixture<AnfitrionComponent>;
  let anfitrion: AnfitrionComponent;

  const raiz = () => fixture.nativeElement as HTMLElement;
  const texto = (selector: string) => raiz().querySelector(selector)?.textContent ?? '';
  const modal = () => texto('.modal');
  const boton = (nombre: string) =>
    Array.from(raiz().querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.includes(nombre));
  const campo = (id: string) => raiz().querySelector<HTMLElement>(`#${id}`)!;
  const opciones = () => Array.from(document.querySelectorAll('[role="option"]')).map(o => o.textContent ?? '');

  /** Elige la opción de una decisión (los radios del modal). */
  function elegirDecision(valor: string): void {
    const radio = raiz().querySelector<HTMLInputElement>(`#dl-${valor}`)!;
    radio.click();
    fixture.detectChanges();
  }

  function escribirJustificacion(texto: string): void {
    const area = raiz().querySelector<HTMLTextAreaElement>('#dl-justificacion')!;
    area.value = texto;
    area.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function escribirNumero(id: string, valor: string): void {
    const input = raiz().querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  /** Elige a un líder en el selector del rechazo. */
  async function elegirNuevoLider(indice = 0): Promise<void> {
    const campoLider = raiz().querySelector<HTMLInputElement>('#dl-nuevo-lider')!;
    campoLider.click();
    fixture.detectChanges();
    (document.querySelectorAll('[role="option"]')[indice] as HTMLElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function abrir(config: Partial<AnfitrionComponent> = {}): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [AnfitrionComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    TestBed.inject(PerfilService).perfil.set({
      documento: '99', nombre: 'Yo Líder', esMiembroComite: false, esJefeInmediato: true, cantidadColaboradores: 0, permisos: []
    } as never);

    fixture = TestBed.createComponent(AnfitrionComponent);
    anfitrion = fixture.componentInstance;
    Object.assign(anfitrion, config);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(c => (c.innerHTML = '')));

  it('ofrece las cuatro decisiones y, aparte, la de rechazar la asignación', async () => {
    await abrir();

    const radios = Array.from(raiz().querySelectorAll<HTMLInputElement>('input[name="decision-lider"]'));
    expect(radios.map(r => r.id)).toEqual(['dl-eliminar', 'dl-simplificar', 'dl-aclarar_procedimiento', 'dl-mantener', 'dl-rechazar']);
  });

  it('no deja continuar sin una decisión, sin justificación larga y sin estimación', async () => {
    await abrir();
    expect(boton('Continuar')!.disabled).toBeTrue();

    elegirDecision('eliminar');
    expect(boton('Continuar')!.disabled).toBeTrue();       // falta la justificación

    escribirJustificacion('Corta');
    expect(boton('Continuar')!.disabled).toBeTrue();       // la justificación necesita 10 caracteres

    escribirJustificacion('La actividad ya no aporta valor.');
    expect(boton('Continuar')!.disabled).toBeTrue();       // falta la estimación

    escribirNumero('dl-personas', '3');
    escribirNumero('dl-horas', '12.5');
    expect(boton('Continuar')!.disabled).toBeFalse();
  });

  it('la estimación exige personas enteras mayores que 0 y horas al mes por persona mayores que 0', async () => {
    await abrir();
    elegirDecision('eliminar');
    escribirJustificacion('La actividad ya no aporta valor.');

    escribirNumero('dl-personas', '2.5');
    escribirNumero('dl-horas', '12.5');
    expect(boton('Continuar')!.disabled).toBeTrue();

    escribirNumero('dl-personas', '3');
    escribirNumero('dl-horas', '0');
    expect(boton('Continuar')!.disabled).toBeTrue();

    escribirNumero('dl-horas', '12.5');
    expect(boton('Continuar')!.disabled).toBeFalse();
  });

  it('muestra el contador de caracteres y avisa de no mencionar al autor', async () => {
    await abrir();
    escribirJustificacion('La actividad ya no aporta valor.');

    expect(modal()).toContain('No menciones al autor de la propuesta');
    expect(modal()).toContain('32 caracteres');
  });

  it('precarga la decisión, la justificación y la estimación de la decisión anterior', async () => {
    await abrir({
      decisionPrevia: 'simplificar',
      justificacionPrevia: 'La actividad ya no aporta valor.',
      estimacionPrevia: { personas: 3, horasMes: 12.5 }
    });

    expect((campo('dl-justificacion') as HTMLTextAreaElement).value).toBe('La actividad ya no aporta valor.');
    expect((campo('dl-personas') as HTMLInputElement).value).toBe('3');
    expect((campo('dl-horas') as HTMLInputElement).value).toBe('12.5');
    expect(boton('Continuar')!.disabled).toBeFalse();
  });

  it('la confirmación resume lo que ocurrirá y, al confirmar, envía la decisión con su justificación y su estimación', async () => {
    await abrir();
    elegirDecision('eliminar');
    escribirJustificacion('La actividad ya no aporta valor.');
    escribirNumero('dl-personas', '3');
    escribirNumero('dl-horas', '12.5');

    boton('Continuar')!.click();
    fixture.detectChanges();

    expect(modal()).toContain('¿Registrar «Eliminar» como su decisión sobre la propuesta #7?');
    expect(modal()).toContain('3 persona(s) × 12.5 h/mes por persona = 37.5 h/mes en total');

    boton('Registrar decisión')!.click();
    fixture.detectChanges();

    expect(anfitrion.guardado).toEqual({
      camino: 'eliminar',
      justificacion: 'La actividad ya no aporta valor.',
      cantidadPersonas: 3,
      horasMes: 12.5
    });
    expect(anfitrion.rechazado).toBeNull();
  });

  it('al rechazar la asignación no hay estimación y el resumen avisa del cambio de líder', async () => {
    await abrir();
    elegirDecision('rechazar');

    expect(raiz().querySelector('#dl-personas')).toBeNull();
    expect(raiz().querySelector('#dl-horas')).toBeNull();
    expect(raiz().querySelector('#dl-nuevo-lider')).not.toBeNull();

    escribirJustificacion('Esta actividad no es de mi área.');
    expect(boton('Continuar')!.disabled).toBeTrue();     // falta el nuevo líder

    await elegirNuevoLider();
    expect(boton('Continuar')!.disabled).toBeFalse();

    boton('Continuar')!.click();
    fixture.detectChanges();
    expect(modal()).toContain('¿Rechazar la asignación de la propuesta #7?');
    expect(modal()).toContain('La propuesta pasa a');

    boton('Rechazar asignación')!.click();
    fixture.detectChanges();

    expect(anfitrion.rechazado).toEqual({ justificacion: 'Esta actividad no es de mi área.', documentoNuevoLider: '10' });
    expect(anfitrion.guardado).toBeNull();
  });

  it('la lista de líderes del rechazo excluye a la persona que decide', async () => {
    await abrir();
    elegirDecision('rechazar');

    const campoLider = raiz().querySelector<HTMLInputElement>('#dl-nuevo-lider')!;
    campoLider.click();
    fixture.detectChanges();

    expect(opciones().length).toBe(2);
    expect(opciones().join(' ')).not.toContain('Yo Líder');
    expect(opciones()[0]).toContain('Lina Líder');
  });

  it('si el líder llegó por un proyecto, el rechazo no pide nuevo líder y avisa de que vuelve a la brigada', async () => {
    await abrir({ origen: 'proyecto' });

    elegirDecision('rechazar');

    expect(raiz().querySelector('#dl-nuevo-lider')).toBeNull();
    expect(modal()).toContain('Se quitará el proyecto y la propuesta volverá a la brigada');

    escribirJustificacion('El proyecto no es de mi área.');
    expect(boton('Continuar')!.disabled).toBeFalse();

    boton('Continuar')!.click();
    fixture.detectChanges();
    boton('Rechazar asignación')!.click();
    fixture.detectChanges();

    expect(anfitrion.rechazado).toEqual({ justificacion: 'El proyecto no es de mi área.', documentoNuevoLider: null });
  });

  it('el botón «Continuar» se habilita solo cuando la justificación cumple los límites', async () => {
    await abrir();
    elegirDecision('eliminar');
    escribirNumero('dl-personas', '3');
    escribirNumero('dl-horas', '12.5');

    escribirJustificacion('a'.repeat(9));
    expect(boton('Continuar')!.disabled).toBeTrue();

    escribirJustificacion('a'.repeat(10));
    expect(boton('Continuar')!.disabled).toBeFalse();

    escribirJustificacion('a'.repeat(2001));
    expect(boton('Continuar')!.disabled).toBeTrue();
  });
});
