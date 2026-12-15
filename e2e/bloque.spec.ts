import { expect, Page } from '@playwright/test';
import { abrirBacklog, aviso, comoApi, elegir, elegirPersona, entrarComo, esperarTabla, fila, filas, reiniciar, test, confirmarModal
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

  /** Deja a la vista solo las propuestas de un líder (filtro por columna), para poder marcarlas sin paginar. */
  async function soloDelLider(page: Page, nombre: string, cuantas: number) {
    await page.getByRole('button', { name: 'Filtrar por Líder' }).click();
    await page.getByRole('dialog', { name: 'Filtros de Líder' }).getByText(nombre, { exact: true }).click();
    await page.keyboard.press('Escape');
    await esperarTabla(page);
    await expect(filas(page)).toHaveCount(cuantas);
  }

  test('UI-BLQ-01 · seleccionar muestra cuántas hay, «Seleccionar todo» marca todas y «Limpiar selección» las suelta', async ({ page, m }) => {
    const [a, b] = m.delMismoLider(3);
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await soloDelLider(page, a.lider!.nombre, m.deLider(a.lider!.documento).length);
    await expect(page.getByText('seleccionadas')).toHaveCount(0);

    await marcar(page, a.id, b.id);
    await expect(page.getByText('2 seleccionadas')).toBeVisible();

    await page.getByLabel('Seleccionar todo').check();
    await expect(page.getByText(`${m.deLider(a.lider!.documento).length} seleccionadas`)).toBeVisible();

    await page.getByRole('button', { name: 'Limpiar selección' }).click();
    await expect(page.getByText('seleccionadas')).toHaveCount(0);
  });

  test('UI-BLQ-02 · asignar responsable en bloque: todas las seleccionadas quedan con ese miembro', async ({ page, m }) => {
    const grupo = m.delMismoLider(3);
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await soloDelLider(page, grupo[0].lider!.nombre, m.deLider(grupo[0].lider!.documento).length);
    await marcar(page, ...grupo.map(p => p.id));

    await page.getByRole('button', { name: 'Asignar responsable' }).click();
    await expect(modal(page)).toContainText('todas');
    await expect(modal(page).getByRole('button', { name: 'Aplicar a todas' })).toBeDisabled();
    await elegirPersona(page, page.locator('#mas-responsable'), m.b3.nombre);
    await modal(page).getByRole('button', { name: 'Aplicar a todas' }).click();

    for (const p of grupo) await expect(fila(page, p.id)).toContainText(m.b3.nombre);
  });

  test('UI-BLQ-03 · asignar proyecto en bloque: las filas muestran el proyecto', async ({ page, request, m }) => {
    const grupo = m.delMismoLider(3);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Taller semanal', 'brigada', m.otroLider(grupo[0]).documento);
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await soloDelLider(page, grupo[0].lider!.nombre, m.deLider(grupo[0].lider!.documento).length);
    await marcar(page, grupo[0].id, grupo[2].id);

    await page.getByRole('button', { name: 'Asignar proyecto' }).click();
    await elegir(page.locator('#mas-proyecto'), 'Taller semanal');
    await modal(page).getByRole('button', { name: 'Aplicar a todas' }).click();

    await expect(fila(page, grupo[0].id)).toContainText('Taller semanal');
    await expect(fila(page, grupo[2].id)).toContainText('Taller semanal');
    await expect(fila(page, grupo[1].id)).not.toContainText('Taller semanal');
  });

  test('UI-BLQ-04 · decisión de brigada en bloque: todas pasan a «En revisión»', async ({ page, m }) => {
    const grupo = m.delMismoLider(3, { camino: 'simplificar' });
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await soloDelLider(page, grupo[0].lider!.nombre, m.deLider(grupo[0].lider!.documento).length);
    await marcar(page, ...grupo.map(p => p.id));

    await page.getByRole('button', { name: 'Decisión de brigada' }).click();
    await page.locator('#mas-decision').selectOption({ label: 'Eliminar' });
    await modal(page).getByRole('button', { name: 'Aplicar a todas' }).click();

    for (const p of grupo) {
      await expect(fila(page, p.id).locator('app-badge-estado').first()).toContainText('En revisión');
    }
  });

  test('UI-BLQ-05 · si alguna no se puede (ya tiene decisión final) el aviso dice cuántas se aplicaron y por qué falló la otra', async ({ page, request, m }) => {
    const grupo = m.delMismoLider(3, { camino: 'simplificar' });
    await (await comoApi(request, grupo[0].lider!.documento)).decisionLider(grupo[0].id, 'simplificar');   // coincide con el autor: bloqueada
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await soloDelLider(page, grupo[0].lider!.nombre, m.deLider(grupo[0].lider!.documento).length);
    await marcar(page, ...grupo.map(p => p.id));

    await page.getByRole('button', { name: 'Decisión de brigada' }).click();
    await page.locator('#mas-decision').selectOption({ label: 'Automatizar' });
    await modal(page).getByRole('button', { name: 'Aplicar a todas' }).click();

    await expect(aviso(page)).toContainText('2 de 3 aplicadas');
    await expect(aviso(page)).toContainText(`#${grupo[0].id}`);
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(fila(page, grupo[1].id).locator('app-badge-estado').first()).toContainText('En revisión');
    await expect(fila(page, grupo[0].id).locator('app-badge-estado').first()).toContainText('En proceso');
  });

  test('UI-BLQ-06 · el menú de decisión de una fila registra la decisión de la brigada, sin asignar responsable', async ({ page, m }) => {
    const [p, otra] = m.delMismoLider(2);
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await soloDelLider(page, p.lider!.nombre, m.deLider(p.lider!.documento).length);
    await expect(fila(page, p.id).locator('app-badge-estado').first()).toContainText('Nueva');

    await fila(page, p.id).getByRole('button', { name: 'Registrar la decisión de la brigada' }).click();
    await page.locator('.acciones-menu-item', { hasText: 'Eliminar' }).click();
    await confirmarModal(page, 'Registrar');

    await expect(fila(page, p.id).locator('app-badge-estado').first()).toContainText('En revisión');
    await expect(fila(page, p.id)).toContainText('Sin responsable');                // decidir no asigna responsable
    await expect(fila(page, otra.id).locator('app-badge-estado').first()).toContainText('Nueva');
  });
});
