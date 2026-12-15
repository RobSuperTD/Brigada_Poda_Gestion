import { expect, test } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, abrirMisDecisiones, aviso, cambiarA, comoApi, confirmar, conDecisionFinal, dato, decidirBrigada, decidirLider, E,
  entrarComo, eventoVisible, etiquetasDeLinea, fila, poner, reiniciar, SUGIERE, tarjetaDecisiones, tarjetaImpacto, tarjetaLinea
} from './apoyo';

/** UI-DEC · las decisiones (usuario, brigada, líder), la decisión final, la confirmación y los bloqueos. */
test.describe('Decisiones', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  const estadoDe = (page: import('@playwright/test').Page) => page.locator('app-badge-estado').first();

  test('UI-DEC-01 · la brigada decide desde el detalle: pasa a «En revisión» y la línea de tiempo lo registra', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.simplificar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);
    await expect(estadoDe(page)).toContainText('Nueva');

    await decidirBrigada(page, 'Eliminar');

    await expect(estadoDe(page)).toContainText('En revisión');
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('—');
    await expect(eventoVisible(page, 'Decisión de la brigada')).toBeVisible();
  });

  test('UI-DEC-02 · el líder derivado decide desde «Mis decisiones» sobre una propuesta sin ficha y queda la decisión final', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar, actividad: 'Pegar datos a mano' }]);
    await entrarComo(page, E.lider1);
    await abrirMisDecisiones(page);
    await expect(fila(page, 150)).toContainText('Pegar datos a mano');
    await expect(fila(page, 150).locator('app-badge-estado')).toContainText('Nueva');

    await fila(page, 150).getByRole('button', { name: 'Registrar mi decisión' }).click();
    await page.locator('.acciones-menu-item', { hasText: 'Eliminar' }).click();
    await expect(aviso(page)).toContainText('¿Registrar «Eliminar» como su decisión sobre la propuesta 150?');
    await aviso(page).getByRole('button', { name: 'Registrar' }).click();

    await expect(fila(page, 150).locator('app-badge-estado')).toContainText('En proceso');
    await expect(fila(page, 150)).toContainText('Eliminar');
  });

  test('UI-DEC-03 · el líder decide desde el detalle («Mi decisión como líder») y ve el resultado', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.simplificar }]);
    await entrarComo(page, E.lider1);
    await abrirDetalle(page, 150);
    await expect(page.getByText('Mi decisión como líder')).toBeVisible();

    await decidirLider(page, 'Eliminar');

    await expect(estadoDe(page)).toContainText('En revisión');
    await expect(dato(tarjetaDecisiones(page), 'Decisión del líder')).toContainText('Eliminar');
  });

  test('UI-DEC-04 · si brigada y líder coinciden aparece la decisión final y las decisiones quedan bloqueadas', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.simplificar }]);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await decidirBrigada(page, 'Eliminar');

    await expect(estadoDe(page)).toContainText('En proceso');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Eliminar');
    await expect(page.getByText('Ya hay decisión final: las decisiones están bloqueadas')).toBeVisible();
    await expect(page.locator('#dec-brigada')).toHaveCount(0);
    await expect(eventoVisible(page, 'Decisión final')).toBeVisible();
  });

  test('UI-DEC-05 · con decisión final el líder tampoco puede cambiar la suya', async ({ page, request }) => {
    await conDecisionFinal(request);
    await entrarComo(page, E.lider1);
    await abrirDetalle(page, 150);

    await expect(page.getByText('Ya hay decisión final: las decisiones están bloqueadas')).toBeVisible();
    await expect(page.locator('#dec-lider')).toHaveCount(0);
  });

  test('UI-DEC-06 · mientras no hay decisión final se puede cambiar la decisión y el historial lo muestra', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.simplificar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await decidirBrigada(page, 'Eliminar');
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
    await decidirBrigada(page, 'Automatizar');

    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Automatizar');
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Decisión de la brigada' })).toHaveCount(2);
  });

  test('UI-DEC-07 · aclarar procedimiento: queda pendiente, quien lo pidió no puede confirmar y otro miembro sí', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await decidirBrigada(page, 'Aclarar procedimiento');

    await expect(page.getByText('Pendiente de confirmación')).toBeVisible();
    await expect(estadoDe(page)).toContainText('En proceso');
    await expect(page.getByText('Usted pidió la aclaración: la confirmación la hace otro miembro')).toBeVisible();
    await expect(page.getByLabel('Confirmación')).toHaveCount(0);
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('—');

    await cambiarA(page, E.brigada2);
    await abrirDetalle(page, 150);
    await confirmar(page, 'Simplificar');

    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Simplificar');
    await expect(page.getByText('Pendiente de confirmación')).toHaveCount(0);
    await expect(estadoDe(page)).toContainText('En proceso');
    await expect(eventoVisible(page, 'Confirmación final')).toBeVisible();
  });

  test('UI-DEC-08 · confirmar «Mantener» cierra la propuesta sin pedir personas ni horas', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.brigada1)).decisionBrigada(150, 'aclarar_procedimiento');
    await entrarComo(page, E.brigada2);
    await abrirDetalle(page, 150);

    await confirmar(page, 'Mantener');

    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Mantener');
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toHaveCount(0);
  });

  test('UI-DEC-09 · brigada y líder coinciden en «Mantener»: la propuesta se cierra sola', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'mantener');
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await decidirBrigada(page, 'Mantener');

    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Mantener');
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Cerrada' })).toBeVisible();
  });

  test('UI-DEC-10 · tabla de decisión: cada combinación de usuario, brigada y líder da el estado y la decisión final esperados', async ({ page, request }) => {
    // [usuario sugiere, brigada decide, líder decide, estado que muestra, decisión final que muestra]
    const filas: [string, string | null, string | null, string, string][] = [
      [SUGIERE.eliminar, null, 'eliminar', 'En proceso', 'Eliminar'],                // líder = usuario, sin la brigada
      [SUGIERE.eliminar, 'eliminar', null, 'En revisión', '—'],                      // sin líder no hay decisión final
      [SUGIERE.noSe, 'eliminar', 'eliminar', 'En proceso', 'Eliminar'],              // brigada = líder; el usuario no pesa
      [SUGIERE.simplificar, 'eliminar', 'simplificar', 'En proceso', 'Simplificar'], // líder y usuario prevalecen
      [SUGIERE.simplificar, 'simplificar', 'eliminar', 'En revisión', '—'],          // usuario y brigada no bastan sin el líder
      [SUGIERE.eliminar, 'aclarar_procedimiento', 'eliminar', 'En proceso', '—'],    // confirmación pendiente
      [SUGIERE.eliminar, 'mantener', 'eliminar', 'En proceso', 'Eliminar'],          // la brigada pedía mantener y no se mantiene
      [SUGIERE.eliminar, 'mantener', 'simplificar', 'En revisión', '—'],
      [SUGIERE.eliminar, 'mantener', 'mantener', 'Cerrada', 'Mantener']
    ];
    await poner(request, filas.map((f, i) => ({ id: 300 + i, autor: E.autor1, camino: f[0] })));
    const brigada = await comoApi(request, E.brigada1);
    const lider = await comoApi(request, E.lider1);
    for (const [i, f] of filas.entries()) {
      if (f[1]) await brigada.decisionBrigada(300 + i, f[1]);
      if (f[2]) await lider.decisionLider(300 + i, f[2]);
    }

    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    for (const [i, f] of filas.entries()) {
      const celda = fila(page, 300 + i);
      await expect(celda.locator('app-badge-estado').first(), `fila ${i + 1} de la tabla`).toContainText(f[3]);
      const final = celda.locator('td').nth(9);   // columna «Decisión final»
      await expect(final, `decisión final de la fila ${i + 1}`).toContainText(f[4]);
    }
    await expect(fila(page, 305).getByText('confirmar')).toBeVisible();   // la de «aclarar»: pide confirmación
  });

  test('UI-DEC-11 · el líder no ve la decisión de la brigada ni al autor en el detalle', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.brigada1)).decisionBrigada(150, 'simplificar');
    await entrarComo(page, E.lider1);
    await abrirDetalle(page, 150);

    await expect(page.getByText('Decisión de la brigada')).toHaveCount(0);
    await expect(page.getByText('Autora Reservada Uno')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(E.autor1);
    await expect(page.getByText('Responsable de la brigada')).toHaveCount(0);
  });

  test('UI-DEC-12 · una decisión no permitida muestra el motivo en un aviso y no cambia nada', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);
    // Mientras la brigada decide, otra persona deja la decisión final (el líder coincide con el autor).
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');

    await decidirBrigada(page, 'Simplificar');

    await expect(aviso(page)).toBeVisible();
    await expect(aviso(page)).toContainText('decisión final');
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Eliminar');
  });
});
