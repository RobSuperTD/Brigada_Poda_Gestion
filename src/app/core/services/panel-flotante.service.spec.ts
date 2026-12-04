import { OverlayModule } from '@angular/cdk/overlay';
import { Component, TemplateRef, ViewChild, ViewContainerRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { PanelFlotanteService } from './panel-flotante.service';

@Component({
  template: `
    <button id="origen">Origen</button>
    <ng-template #panel><div class="contenido">Contenido</div></ng-template>
  `
})
class HostComponent {
  @ViewChild('panel', { read: TemplateRef }) plantilla!: TemplateRef<unknown>;
  @ViewChild('panel', { read: ViewContainerRef }) contenedor!: ViewContainerRef;
}

describe('PanelFlotanteService', () => {
  let servicio: PanelFlotanteService;
  let fixture: ComponentFixture<HostComponent>;

  const abrir = (id: string, origen: HTMLElement): void => {
    const host = fixture.componentInstance;
    servicio.abrir(id, host.plantilla, {}, { origen }, host.contenedor);
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OverlayModule, HostComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    servicio = TestBed.inject(PanelFlotanteService);
  });

  afterEach(() => {
    servicio?.cerrar();
  });

  it('registra el panel abierto y permite saber cuál es', () => {
    const origen = fixture.nativeElement.querySelector('#origen') as HTMLElement;

    abrir('columna-1', origen);

    expect(servicio.abiertoId()).toBe('columna-1');
    expect(servicio.estaAbierto('columna-1')).toBeTrue();
    expect(servicio.estaAbierto('columna-2')).toBeFalse();
  });

  it('cierra el panel anterior al abrir otro (cierre mutuo)', () => {
    const origen = fixture.nativeElement.querySelector('#origen') as HTMLElement;

    abrir('columna-1', origen);
    abrir('columna-2', origen);

    expect(servicio.abiertoId()).toBe('columna-2');
    expect(servicio.estaAbierto('columna-1')).toBeFalse();
  });

  it('cierra el panel con la tecla Escape', () => {
    const origen = fixture.nativeElement.querySelector('#origen') as HTMLElement;

    abrir('columna-1', origen);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(servicio.abiertoId()).toBeNull();
  });

  it('cierra el panel al pulsar fuera de él', () => {
    const origen = fixture.nativeElement.querySelector('#origen') as HTMLElement;

    abrir('columna-1', origen);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    expect(servicio.abiertoId()).toBeNull();
  });

  it('no cierra el panel al pulsar su botón de origen', () => {
    const origen = fixture.nativeElement.querySelector('#origen') as HTMLElement;

    abrir('columna-1', origen);
    origen.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    expect(servicio.abiertoId()).toBe('columna-1');
  });

  it('genera identificadores únicos', () => {
    expect(servicio.nuevoId('columna')).not.toBe(servicio.nuevoId('columna'));
  });
});
