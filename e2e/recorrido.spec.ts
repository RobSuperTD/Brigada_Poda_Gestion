import { expect, test } from '@playwright/test';
import { elegir, cerrarPropuesta, aviso,
  abrirBacklog, abrirDetalle, abrirMisDecisiones, cambiarA, confirmar, CORREO, dato, decidirBrigada, decidirLider, dmPara, E, entrarComo, estado,
  etiquetasDeLinea, fila, irAlMenu, poner, reiniciar, slack, SUGIERE, tarjetaDecisiones, tarjetaImpacto, tarjetaLider, tarjetaProyecto,
  tarjetaSeguimientos
} from './apoyo';

/** UI-REC · la vida completa de una propuesta, contada como la viven las personas: de la respuesta del formulario al cierre. */
test('UI-REC-01 · una propuesta recorre toda la aplicación: formulario → brigada → líder → proyecto → seguimiento → cierre', async ({ page, request }) => {
  test.setTimeout(150_000);
  await reiniciar(request);

  // 1. Dos personas responden el formulario. Nadie ha abierto la aplicación: no hay fichas ni eventos.
  await poner(request, [
    { id: 150, autor: E.autor1, camino: SUGIERE.eliminar, actividad: 'Pegar datos a mano' },
    { id: 151, autor: E.autor3, camino: SUGIERE.simplificar, actividad: 'Conciliar inventario' }
  ]);

  // 2. La brigada ve las dos como «Nueva», con su líder por jerarquía.
  await entrarComo(page, E.brigada2);
  await abrirBacklog(page);
  await expect(fila(page, 150).locator('app-badge-estado').first()).toContainText('Nueva');
  await expect(fila(page, 150)).toContainText('Lider Uno');
  await expect(fila(page, 151)).toContainText('Lider Dos');
  expect(await estado(request)).toMatchObject({ fichas: 0, eventos: 0 });

  // 3. Brigada Dos decide sobre la 150: pasa a «En revisión», se crea la ficha y se reparte el responsable.
  await abrirDetalle(page, 150);
  await decidirBrigada(page, 'Simplificar');
  await expect(page.locator('app-badge-estado').first()).toContainText('En revisión');
  await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Brigada Uno');
  expect((await estado(request)).fichas).toBe(1);

  // 4. El líder la encuentra en «Mis decisiones» sin ver al autor ni lo que decidió la brigada, y decide lo mismo que la brigada.
  await cambiarA(page, E.lider1);
  await abrirMisDecisiones(page);
  await expect(fila(page, 150)).toContainText('Pegar datos a mano');
  await expect(page.locator('body')).not.toContainText('Autora Reservada Uno');
  await abrirDetalle(page, 150);
  await expect(page.getByText('Decisión de la brigada')).toHaveCount(0);
  await decidirLider(page, 'Simplificar');
  await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Simplificar');
  await expect(page.locator('app-badge-estado').first()).toContainText('En proceso');

  // 5. El responsable (Brigada Uno) crea un proyecto y asocia la propuesta; programa un seguimiento y lo da por realizado.
  await cambiarA(page, E.brigada1);
  await irAlMenu(page, 'Proyectos');
  await page.getByRole('button', { name: 'Nuevo proyecto' }).click();
  await page.locator('#py-nombre').fill('Automatizar conciliaciones');
  await page.locator('#py-tipo').selectOption({ label: 'Brigada' });
  await page.locator('.modal.d-block').getByLabel('Buscar a la persona líder…').fill('Lider Tres');
  await page.getByRole('option', { name: /Lider Tres/ }).click();
  await page.locator('.modal.d-block').getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Automatizar conciliaciones' })).toBeVisible();

  await abrirDetalle(page, 150);
  await elegir(page.locator('#proyecto'), 'Automatizar conciliaciones');
  await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('.linea li', { hasText: 'Proyecto asociado' })).toHaveCount(1);
  await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Uno');   // proyecto de brigada: el líder no cambia

  await page.locator('#seg-titulo').fill('Revisar el avance con el equipo');
  await page.locator('#seg-fecha').fill('2026-12-30T09:00');
  await page.getByRole('button', { name: 'Programar' }).click();
  await expect(tarjetaSeguimientos(page)).toContainText('Revisar el avance con el equipo');
  await tarjetaSeguimientos(page).getByRole('button', { name: 'Realizado' }).click();
  await aviso(page).getByRole('button', { name: 'Marcar realizado' }).click();
  await expect(tarjetaSeguimientos(page).locator('app-badge-estado')).toContainText('Realizado');

  // 6. Registra el impacto y cierra.
  await tarjetaImpacto(page).getByLabel('Personas').fill('3');
  await tarjetaImpacto(page).getByLabel('Horas/mes').fill('12');
  await tarjetaImpacto(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(dato(tarjetaImpacto(page), 'Horas al mes liberadas')).toContainText('12');
  await cerrarPropuesta(page);
  await expect(page.locator('app-badge-estado').first()).toContainText('Cerrada');

  // 7. La línea de tiempo cuenta la historia completa, en orden.
  const etiquetas = (await etiquetasDeLinea(page)).filter(e => e !== 'Aviso por Slack').reverse();   // la línea de tiempo muestra lo más reciente arriba
  expect(etiquetas).toEqual([
    'Ingresada desde el formulario', 'Responsable asignado', 'Líder asignado', 'Decisión de la brigada', 'Decisión del líder', 'Decisión final',
    'Proyecto asociado', 'Seguimiento programado', 'Seguimiento realizado', 'Impacto registrado', 'Cerrada'
  ]);

  // 8. El backlog y las tarjetas reflejan el estado: una cerrada y otra todavía nueva.
  await abrirBacklog(page);
  await expect(fila(page, 150).locator('app-badge-estado').first()).toContainText('Cerrada');
  await expect(fila(page, 150)).toContainText('Automatizar conciliaciones');
  await expect(fila(page, 151).locator('app-badge-estado').first()).toContainText('Nueva');
  await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Cerradas' })).toContainText('1');
  await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Nuevas' })).toContainText('1');

  // 9. El líder ve su propuesta cerrada; el autor de la 150 recibió el aviso de la decisión final y nunca vio la aplicación.
  await cambiarA(page, E.lider1);
  await abrirMisDecisiones(page);
  await expect(fila(page, 150).locator('app-badge-estado').first()).toContainText('Cerrada');

  const mensajes = await slack(request);
  const alAutor = dmPara(mensajes, CORREO.autor1).map(m => m.texto).join('\n');
  expect(alAutor).toContain('decisión final');
  expect(alAutor).not.toContain('/propuesta/');
  expect(dmPara(mensajes, CORREO.lider1).length).toBeGreaterThan(0);
  expect(dmPara(mensajes, CORREO.brigada1).length).toBeGreaterThan(0);
});

test('UI-REC-02 · el camino de «aclarar procedimiento»: una persona lo pide, otra confirma y la propuesta se cierra con «Mantener»', async ({ page, request }) => {
  test.setTimeout(90_000);
  await reiniciar(request);
  await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);

  await entrarComo(page, E.brigada1);
  await abrirDetalle(page, 150);
  await decidirBrigada(page, 'Aclarar procedimiento');
  await expect(page.getByText('Pendiente de confirmación')).toBeVisible();
  await expect(page.getByText('Usted pidió la aclaración: la confirmación la hace otro miembro')).toBeVisible();

  await cambiarA(page, E.lider1);
  await abrirDetalle(page, 150);
  await decidirLider(page, 'Eliminar');
  await expect(page.getByText('Pendiente de confirmación')).toBeVisible();   // el líder tampoco puede cambiar mientras se confirma

  await cambiarA(page, E.brigada3);
  await abrirDetalle(page, 150);
  await confirmar(page, 'Mantener');

  await expect(page.locator('app-badge-estado').first()).toContainText('Cerrada');
  await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Mantener');
});
