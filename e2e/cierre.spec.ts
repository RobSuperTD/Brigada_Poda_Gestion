import { expect, test } from '@playwright/test';
import { cerrarPropuesta,
  abrirBacklog, abrirDetalle, aviso, comoApi, conDecisionFinal, dato, E, entrarComo, eventoVisible, fila, poner, reiniciar, SUGIERE,
  tarjetaDecisiones, tarjetaImpacto
} from './apoyo';

/** UI-CIE · personas y horas/mes antes de cerrar, y el cierre. */
test.describe('Impacto y cierre', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  const estadoDe = (page: import('@playwright/test').Page) => page.locator('app-badge-estado').first();

  test('UI-CIE-01 · para cerrar hacen falta las personas y las horas/mes; con ellas la propuesta se cierra', async ({ page, request }) => {
    await conDecisionFinal(request);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);
    await expect(tarjetaImpacto(page)).toContainText('Para cerrar hacen falta las personas y las horas al mes');

    // Sin impacto: la aplicación avisa el motivo y no cierra.
    await cerrarPropuesta(page);
    await expect(aviso(page)).toContainText('personas');
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(estadoDe(page)).toContainText('En proceso');

    await tarjetaImpacto(page).getByLabel('Personas').fill('3');
    await tarjetaImpacto(page).getByLabel('Horas/mes').fill('12.5');
    await tarjetaImpacto(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(dato(tarjetaImpacto(page), 'Personas')).toContainText('3');
    await expect(dato(tarjetaImpacto(page), 'Horas al mes liberadas')).toContainText('12.5');

    await cerrarPropuesta(page);

    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(tarjetaImpacto(page).getByText('Cerrada el')).toBeVisible();
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toHaveCount(0);
    await expect(eventoVisible(page, 'Impacto registrado')).toBeVisible();
    await expect(eventoVisible(page, 'Cerrada')).toBeVisible();
  });

  test('UI-CIE-02 · un impacto inválido (cero personas o cero horas) se rechaza con un aviso', async ({ page, request }) => {
    await conDecisionFinal(request);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await tarjetaImpacto(page).getByLabel('Personas').fill('0');
    await tarjetaImpacto(page).getByLabel('Horas/mes').fill('5');
    await tarjetaImpacto(page).getByRole('button', { name: 'Guardar' }).click();

    await expect(aviso(page)).toBeVisible();
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(dato(tarjetaImpacto(page), 'Personas')).toContainText('—');
  });

  test('UI-CIE-03 · el impacto se puede corregir antes de cerrar y cada registro queda en la línea de tiempo', async ({ page, request }) => {
    await conDecisionFinal(request);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    for (const [personas, horas] of [['2', '8'], ['5', '20']]) {
      await tarjetaImpacto(page).getByLabel('Personas').fill(personas);
      await tarjetaImpacto(page).getByLabel('Horas/mes').fill(horas);
      await tarjetaImpacto(page).getByRole('button', { name: 'Guardar' }).click();
      await expect(dato(tarjetaImpacto(page), 'Personas')).toContainText(personas);
    }

    await expect(dato(tarjetaImpacto(page), 'Horas al mes liberadas')).toContainText('20');
    await expect(page.locator('.linea li', { hasText: 'Impacto registrado' })).toHaveCount(2);
  });

  test('UI-CIE-04 · antes de la decisión final no hay formulario de impacto ni botón de cerrar', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.simplificar }]);
    await (await comoApi(request, E.brigada1)).decisionBrigada(150, 'eliminar');
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toHaveCount(0);
    await expect(tarjetaImpacto(page).getByLabel('Personas')).toHaveCount(0);
  });

  test('UI-CIE-05 · el líder no ve «Impacto y cierre»', async ({ page, request }) => {
    await conDecisionFinal(request);
    await entrarComo(page, E.lider1);
    await abrirDetalle(page, 150);

    await expect(page.getByText('Impacto y cierre')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cerrar propuesta' })).toHaveCount(0);
  });

  test('UI-CIE-06 · una propuesta cerrada no admite más cambios y el backlog la muestra «Cerrada»', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    const brigada = await comoApi(request, E.brigada1);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');
    await brigada.impacto(150, 3, 12);
    await brigada.cerrar(150);
    await entrarComo(page, E.brigada1);

    await abrirDetalle(page, 150);
    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(page.getByText('Ya hay decisión final: las decisiones están bloqueadas')).toBeVisible();
    await expect(page.locator('#dec-brigada')).toHaveCount(0);
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Eliminar');

    await abrirBacklog(page);
    await expect(fila(page, 150).locator('app-badge-estado')).toContainText('Cerrada');
    await expect(fila(page, 150).getByRole('button', { name: 'Registrar la decisión de la brigada' })).toBeDisabled();
  });
});
