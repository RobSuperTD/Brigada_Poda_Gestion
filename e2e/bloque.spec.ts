import { expect, Page, test } from '@playwright/test';
import {
  abrirBacklog, elegir, aviso, comoApi, CORREO, conDecisionFinal, dmPara, E, entrarComo, fila, filas, poner, reiniciar, slack, SUGIERE
} from './apoyo';

/** UI-BLQ · acciones sobre varias propuestas a la vez desde el backlog, y la decisión rápida por fila. */
test.describe('Backlog: acciones en bloque', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  /** Marca las casillas una por una (cada marca vuelve a pintar la barra de acciones). */
  async function marcar(page: Page, ...ids: number[]) {
    for (const id of ids) {
      await page.getByLabel(`Seleccionar la propuesta ${id}`).check();
    }
  }
  const modal = (page: Page) => page.locator('.modal.d-block');

  async function tresPropuestas(request: Parameters<typeof poner>[0]) {
    await poner(request, [
      { id: 150, autor: E.autor1, camino: SUGIERE.eliminar },
      { id: 151, autor: E.autor1, camino: SUGIERE.simplificar },
      { id: 152, autor: E.autor3, camino: SUGIERE.automatizar }
    ]);
  }

  test('UI-BLQ-01 · seleccionar muestra cuántas hay, «Seleccionar todo» marca todas y «Limpiar selección» las suelta', async ({ page, request }) => {
    await tresPropuestas(request);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    await expect(page.getByText('seleccionadas')).toHaveCount(0);

    await marcar(page, 150, 151);
    await expect(page.getByText('2 seleccionadas')).toBeVisible();

    await page.getByLabel('Seleccionar todo').check();
    await expect(page.getByText('3 seleccionadas')).toBeVisible();

    await page.getByRole('button', { name: 'Limpiar selección' }).click();
    await expect(page.getByText('seleccionadas')).toHaveCount(0);
  });

  test('UI-BLQ-02 · asignar responsable en bloque: todas las seleccionadas quedan con ese miembro y se le avisa por Slack', async ({ page, request }) => {
    await tresPropuestas(request);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    await marcar(page, 150, 151, 152);

    await page.getByRole('button', { name: 'Asignar responsable' }).click();
    await expect(modal(page)).toContainText('todas');
    await expect(modal(page).getByRole('button', { name: 'Aplicar a todas' })).toBeDisabled();
    await page.locator('#mas-responsable').selectOption({ label: 'Brigada Tres' });
    await modal(page).getByRole('button', { name: 'Aplicar a todas' }).click();

    for (const id of [150, 151, 152]) await expect(fila(page, id)).toContainText('Brigada Tres');
    await expect.poll(async () => dmPara(await slack(request), CORREO.brigada3).length).toBeGreaterThan(0);
  });

  test('UI-BLQ-03 · asignar proyecto en bloque: las filas muestran el proyecto', async ({ page, request }) => {
    await tresPropuestas(request);
    await (await comoApi(request, E.brigada1)).crearProyecto('Taller semanal', 'brigada', E.lider3);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    await marcar(page, 150, 152);

    await page.getByRole('button', { name: 'Asignar proyecto' }).click();
    await elegir(page.locator('#mas-proyecto'), 'Taller semanal');
    await modal(page).getByRole('button', { name: 'Aplicar a todas' }).click();

    await expect(fila(page, 150)).toContainText('Taller semanal');
    await expect(fila(page, 152)).toContainText('Taller semanal');
    await expect(fila(page, 151)).not.toContainText('Taller semanal');
  });

  test('UI-BLQ-04 · decisión de brigada en bloque: todas pasan a «En revisión» con esa decisión', async ({ page, request }) => {
    await tresPropuestas(request);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    await marcar(page, 150, 151, 152);

    await page.getByRole('button', { name: 'Decisión de brigada' }).click();
    await page.locator('#mas-decision').selectOption({ label: 'Simplificar' });
    await modal(page).getByRole('button', { name: 'Aplicar a todas' }).click();

    for (const id of [150, 151, 152]) {
      await expect(fila(page, id).locator('app-badge-estado').first()).toContainText('En revisión');
    }
    await expect(filas(page)).toHaveCount(3);
  });

  test('UI-BLQ-05 · si alguna no se puede (ya tiene decisión final) el aviso dice cuántas se aplicaron y por qué falló la otra', async ({ page, request }) => {
    await tresPropuestas(request);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');   // decisión final: la 150 queda bloqueada
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    await marcar(page, 150, 151, 152);

    await page.getByRole('button', { name: 'Decisión de brigada' }).click();
    await page.locator('#mas-decision').selectOption({ label: 'Automatizar' });
    await modal(page).getByRole('button', { name: 'Aplicar a todas' }).click();

    await expect(aviso(page)).toContainText('2 de 3 aplicadas');
    await expect(aviso(page)).toContainText('#150');
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(fila(page, 151).locator('app-badge-estado').first()).toContainText('En revisión');
    await expect(fila(page, 150).locator('app-badge-estado').first()).toContainText('En proceso');
  });

  test('UI-BLQ-06 · el menú de decisión de una fila registra la decisión de la brigada y asigna responsable', async ({ page, request }) => {
    await tresPropuestas(request);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    await expect(fila(page, 151).locator('app-badge-estado').first()).toContainText('Nueva');

    await fila(page, 151).getByRole('button', { name: 'Registrar la decisión de la brigada' }).click();
    await page.locator('.acciones-menu-item', { hasText: 'Eliminar' }).click();

    await expect(fila(page, 151).locator('app-badge-estado').first()).toContainText('En revisión');
    await expect(fila(page, 151)).toContainText('Brigada Uno');       // responsable asignado al decidir
    await expect(fila(page, 150).locator('app-badge-estado').first()).toContainText('Nueva');
  });
});
