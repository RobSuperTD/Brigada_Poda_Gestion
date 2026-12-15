import { expect, Page } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, aviso, cerrarPropuesta, comoApi, conDecisionFinal, dato, entrarComo, eventoVisible, fila, reiniciar, test,
  tarjetaDecisiones, tarjetaImpacto
} from './apoyo';

/** UI-CIE · personas y horas/mes antes de cerrar, y el cierre. */
test.describe('Impacto y cierre', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  const estadoDe = (page: Page) => page.locator('app-badge-estado').first();

  test('UI-CIE-01 · para cerrar hacen falta las personas afectadas y las horas al mes liberadas; con ellas la propuesta se cierra', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    await expect(tarjetaImpacto(page)).toContainText('Para cerrar hacen falta las personas afectadas y las horas al mes liberadas');

    // Sin impacto: la aplicación avisa el motivo y no cierra.
    await cerrarPropuesta(page);
    await expect(aviso(page)).toContainText('personas');
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(estadoDe(page)).toContainText('En proceso');

    await tarjetaImpacto(page).getByLabel('Personas afectadas').fill('3');
    await tarjetaImpacto(page).getByLabel('Horas al mes liberadas').fill('12.5');
    await tarjetaImpacto(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(dato(tarjetaImpacto(page), 'Personas afectadas')).toContainText('3');
    await expect(dato(tarjetaImpacto(page), 'Horas al mes liberadas')).toContainText('12.5');

    await cerrarPropuesta(page);

    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(tarjetaImpacto(page).getByText('Cerrada el')).toBeVisible();
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toHaveCount(0);
    await expect(eventoVisible(page, 'Impacto registrado')).toBeVisible();
    await expect(eventoVisible(page, 'Cerrada')).toBeVisible();
  });

  test('UI-CIE-02 · un impacto inválido (cero personas o cero horas) se rechaza con un aviso', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await tarjetaImpacto(page).getByLabel('Personas afectadas').fill('0');
    await tarjetaImpacto(page).getByLabel('Horas al mes liberadas').fill('5');
    await tarjetaImpacto(page).getByRole('button', { name: 'Guardar' }).click();

    await expect(aviso(page)).toBeVisible();
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(dato(tarjetaImpacto(page), 'Personas afectadas')).toContainText('—');
  });

  test('UI-CIE-03 · el impacto se puede corregir antes de cerrar y cada registro queda en la línea de tiempo', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    for (const [personas, horas] of [['2', '8'], ['5', '20']]) {
      await tarjetaImpacto(page).getByLabel('Personas afectadas').fill(personas);
      await tarjetaImpacto(page).getByLabel('Horas al mes liberadas').fill(horas);
      await tarjetaImpacto(page).getByRole('button', { name: 'Guardar' }).click();
      await expect(dato(tarjetaImpacto(page), 'Personas afectadas')).toContainText(personas);
    }

    await expect(dato(tarjetaImpacto(page), 'Horas al mes liberadas')).toContainText('20');
    await expect(page.locator('.linea li', { hasText: 'Impacto registrado' })).toHaveCount(2);
  });

  test('UI-CIE-04 · antes de la decisión final no hay formulario de impacto ni botón de cerrar', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    await (await comoApi(request, m.b1.documento)).decisionBrigada(p.id, 'eliminar');
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toHaveCount(0);
    await expect(tarjetaImpacto(page).getByLabel('Personas afectadas')).toHaveCount(0);
  });

  test('UI-CIE-05 · el líder no ve «Impacto y cierre»', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, p.lider!.documento);
    await abrirDetalle(page, p.id);

    await expect(page.getByText('Impacto y cierre')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cerrar propuesta' })).toHaveCount(0);
  });

  test('UI-CIE-06 · una propuesta cerrada no admite más cambios y el backlog la muestra «Cerrada»', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    const brigada = await comoApi(request, m.b1.documento);
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'eliminar');
    await brigada.impacto(p.id, 3, 12);
    await brigada.cerrar(p.id);
    await entrarComo(page, m.b1.documento);

    await abrirDetalle(page, p.id);
    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(page.getByText('Ya hay decisión final: las decisiones están bloqueadas')).toBeVisible();
    await expect(page.locator('#dec-brigada')).toHaveCount(0);
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Eliminar');

    await abrirBacklog(page);
    await page.getByLabel('Buscar en el backlog').fill(String(p.id));
    await expect(fila(page, p.id).locator('app-badge-estado')).toContainText('Cerrada');
    await expect(fila(page, p.id).getByRole('button', { name: 'Registrar la decisión de la brigada' })).toBeDisabled();
  });
});
