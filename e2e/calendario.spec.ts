import { expect, Page } from '@playwright/test';
import { abrirDetalle, aviso, comoApi, elegir, entrarComo, irAlMenu, reiniciar, test, confirmarModal, modal
} from './apoyo';

/** UI-CAL · el calendario de seguimientos de propuestas y de proyectos. */
test.describe('Calendario', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  /** Fecha de hoy (más `dias`) a la hora indicada, en el formato de un `datetime-local` y en ISO para la API. */
  function cuando(dias: number, hora: number) {
    const f = new Date();
    f.setDate(f.getDate() + dias);
    f.setHours(hora, 0, 0, 0);
    const p = (n: number) => String(n).padStart(2, '0');
    return {
      local: `${f.getFullYear()}-${p(f.getMonth() + 1)}-${p(f.getDate())}T${p(f.getHours())}:00`,
      iso: f.toISOString()
    };
  }

  async function abrirCalendario(page: Page) {
    await irAlMenu(page, 'Calendario');
    await expect(page.getByRole('heading', { name: 'Calendario' })).toBeVisible();
  }

  test('UI-CAL-01 · el seguimiento de una propuesta aparece el día que toca en la vista de mes y lleva a la propuesta', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    const p = m.uno();
    await (await comoApi(request, m.b1.documento)).seguimiento({ idPropuesta: p.id, titulo: 'Llamar a producción', fechaProgramada: cuando(0, 10).iso });
    await entrarComo(page, m.b1.documento);

    await abrirCalendario(page);

    const evento = page.getByRole('gridcell').getByRole('button', { name: /Llamar a producción/ });
    await expect(evento).toHaveCount(1);
    await expect(page.getByRole('gridcell').filter({ has: page.getByRole('button', { name: /Llamar a producción/ }) })).toHaveClass(/hoy/);
    await evento.click();
    await expect(page).toHaveURL(new RegExp(`/propuesta/${p.id}`));
  });

  test('UI-CAL-02 · las vistas Semana y Lista muestran los mismos seguimientos y «Hoy» regresa a la fecha actual', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    const p = m.uno();
    const brigada = await comoApi(request, m.b1.documento);
    await brigada.seguimiento({ idPropuesta: p.id, titulo: 'Seguimiento de hoy', fechaProgramada: cuando(0, 9).iso });
    await brigada.seguimiento({ idPropuesta: p.id, titulo: 'Seguimiento lejano', fechaProgramada: cuando(60, 9).iso });
    await entrarComo(page, m.b1.documento);
    await abrirCalendario(page);

    await page.getByRole('button', { name: 'Semana', exact: true }).click();
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Seguimiento de hoy/ })).toHaveCount(1);
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Seguimiento lejano/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    await expect(page.locator('.list-group-item', { hasText: 'Seguimiento de hoy' })).toContainText(`Propuesta #${p.id}`);

    await page.getByRole('button', { name: 'Mes', exact: true }).click();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Seguimiento de hoy/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Hoy', exact: true }).click();
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Seguimiento de hoy/ })).toHaveCount(1);
  });

  test('UI-CAL-03 · la brigada programa desde el calendario un seguimiento de un proyecto y lo gestiona en un aviso', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Taller semanal', 'brigada', l1.documento);
    await entrarComo(page, m.b1.documento);
    await abrirCalendario(page);

    await page.getByRole('button', { name: 'Programar seguimiento' }).click();   // abre el modal
    await elegir(page.locator('#cal-proyecto'), 'Taller semanal');
    await page.locator('#cal-titulo').fill('Reunión de arranque');
    await page.locator('#cal-fecha').fill(cuando(0, 14).local);
    await page.getByRole('button', { name: 'Programar', exact: true }).click();

    const evento = page.getByRole('gridcell').getByRole('button', { name: /Reunión de arranque/ });
    await expect(evento).toHaveCount(1);
    await expect(page.locator('#cal-titulo')).toHaveCount(0);   // el modal se cierra al programar

    await evento.click();                                   // un proyecto no tiene detalle: se abre un aviso
    await expect(modal(page)).toContainText('Taller semanal');
    await confirmarModal(page, 'Marcar realizado');                    // elige «realizado»…
    await modal(page).getByLabel('Nota de resultado (opcional)').fill('Se acordó el calendario');
    await confirmarModal(page, 'Marcar realizado');                    // …y lo confirma con su nota
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    await expect(page.locator('.list-group-item', { hasText: 'Reunión de arranque' })).toContainText('Realizado');
  });

  test('UI-CAL-04 · programar sin proyecto, título o fecha avisa qué falta', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Taller semanal', 'brigada', l1.documento);
    await entrarComo(page, m.b1.documento);
    await abrirCalendario(page);

    await page.getByRole('button', { name: 'Programar seguimiento' }).click();   // abre el modal
    await page.locator('#cal-titulo').fill('Sin proyecto ni fecha');
    await page.getByRole('button', { name: 'Programar', exact: true }).click();

    await expect(aviso(page)).toContainText('Elija el proyecto');
    await aviso(page).getByRole('button').first().click();
    await expect(page.locator('#cal-titulo')).toHaveValue('Sin proyecto ni fecha');   // el modal sigue abierto con lo escrito
  });

  test('UI-CAL-05 · un seguimiento cancelado se marca distinto y ya no se puede gestionar', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    const p = m.uno();
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    await page.locator('#seg-titulo').fill('Se cancela');
    await page.locator('#seg-fecha').fill(cuando(0, 11).local);
    await page.getByRole('button', { name: 'Programar' }).click();
    await page.locator('app-badge-estado', { hasText: 'Programado' }).waitFor();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await confirmarModal(page, 'Cancelar seguimiento');
    await expect(page.locator('app-badge-estado', { hasText: 'Cancelado' })).toBeVisible();

    await abrirCalendario(page);

    await expect(page.getByRole('gridcell').getByRole('button', { name: /Se cancela/ })).toHaveClass(/cancelado/);
  });

  test('UI-CAL-06 · el líder de un proyecto de brigada ve y programa sus seguimientos; los de otros proyectos no los ve', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    const brigada = await comoApi(request, m.b1.documento);
    const propio = await brigada.crearProyecto('Proyecto del líder', 'brigada', l1.documento);
    const ajeno = await brigada.crearProyecto('Proyecto ajeno', 'brigada', l2.documento);
    await brigada.seguimiento({ idProyecto: propio, titulo: 'Visita propia', fechaProgramada: cuando(0, 9).iso });
    await brigada.seguimiento({ idProyecto: ajeno, titulo: 'Visita ajena', fechaProgramada: cuando(0, 10).iso });
    await entrarComo(page, l1.documento);

    await abrirCalendario(page);

    await expect(page.getByText('Seguimientos de los proyectos de brigada que usted lidera')).toBeVisible();
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Visita propia/ })).toHaveCount(1);
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Visita ajena/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Programar seguimiento' }).click();   // abre el modal
    await elegir(page.locator('#cal-proyecto'), 'Proyecto del líder');
    await page.locator('#cal-titulo').fill('Nueva visita');
    await page.locator('#cal-fecha').fill(cuando(0, 16).local);
    await page.getByRole('button', { name: 'Programar', exact: true }).click();
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Nueva visita/ })).toHaveCount(1);
  });

  test('UI-CAL-07 · un colaborador sin proyectos entra al calendario y lo ve vacío, sin botón para programar', async ({ page, m }) => {
    const [l1, l2] = m.lideres(2);
    await entrarComo(page, m.libre().documento);

    await abrirCalendario(page);

    await expect(page.getByText('Seguimientos de los proyectos de brigada que usted lidera')).toBeVisible();
    await expect(page.getByRole('gridcell').getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Programar seguimiento' })).toHaveCount(0);
  });
});
