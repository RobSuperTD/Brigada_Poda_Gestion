import { expect, Page } from '@playwright/test';
import { abrirDetalle, aviso, comoApi, conDecisionFinal, entrarComo, irAlMenu, reiniciar, test, confirmarModal
} from './apoyo';

/** UI-CAL · el calendario de seguimientos de las propuestas. */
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
    await expect(page.locator('section.calendario')).toBeVisible();
  }

  test('UI-CAL-01 · el seguimiento de una propuesta aparece el día que toca en la vista de mes y lleva a la propuesta', async ({ page, request, m }) => {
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

  test('UI-CAL-03 · la brigada programa desde el calendario un seguimiento a una propuesta y este aparece en el calendario', async ({ page, request, m }) => {
    const p = m.uno();
    await entrarComo(page, m.b1.documento);
    await abrirCalendario(page);

    await page.getByRole('button', { name: 'Programar seguimiento a una propuesta' }).click();   // abre el modal
    await page.locator('#cal-busqueda').fill(String(p.id));
    await page.getByRole('button', { name: new RegExp(`#${p.id} ·`) }).click();                 // elige la propuesta
    await page.locator('#cal-titulo').fill('Reunión de arranque');
    await page.locator('#cal-fecha').fill(cuando(0, 14).local);
    await page.getByRole('button', { name: 'Programar', exact: true }).click();

    const evento = page.getByRole('gridcell').getByRole('button', { name: /Reunión de arranque/ });
    await expect(evento).toHaveCount(1);
    await expect(page.locator('#cal-titulo')).toHaveCount(0);   // el modal se cierra al programar

    await evento.click();                                   // el seguimiento lleva a la propuesta
    await expect(page).toHaveURL(new RegExp(`/propuesta/${p.id}`));
  });

  test('UI-CAL-04 · programar sin propuesta, título o fecha avisa qué falta', async ({ page, request, m }) => {
    await entrarComo(page, m.b1.documento);
    await abrirCalendario(page);

    await page.getByRole('button', { name: 'Programar seguimiento a una propuesta' }).click();   // abre el modal
    await page.locator('#cal-titulo').fill('Sin propuesta ni fecha');
    await page.getByRole('button', { name: 'Programar', exact: true }).click();

    await expect(aviso(page)).toContainText('Elija la propuesta');
    await aviso(page).getByRole('button').first().click();
    await expect(page.locator('#cal-titulo')).toHaveValue('Sin propuesta ni fecha');   // el modal sigue abierto con lo escrito
  });

  test('UI-CAL-05 · un seguimiento cancelado se marca distinto y ya no se puede gestionar', async ({ page, request, m }) => {
    const p = m.uno();
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    await page.locator('#seg-titulo').fill('Se cancela');
    await page.locator('#seg-fecha').fill(cuando(0, 11).local);
    await page.getByRole('button', { name: 'Programar', exact: true }).click();
    await page.locator('app-badge-estado', { hasText: 'Programado' }).waitFor();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await confirmarModal(page, 'Cancelar seguimiento');
    await expect(page.locator('app-badge-estado', { hasText: 'Cancelado' })).toBeVisible();

    await abrirCalendario(page);

    await expect(page.getByRole('gridcell').getByRole('button', { name: /Se cancela/ })).toHaveClass(/cancelado/);
  });

  test('UI-CAL-06 · el líder ve el calendario sin botón de crear y solo los seguimientos en los que está involucrado', async ({ page, request, m }) => {
    const p = m.uno();
    await conDecisionFinal(request, p);        // la ficha queda con su líder guardado
    const brigada = await comoApi(request, m.b1.documento);
    await brigada.seguimiento({ idPropuesta: p.id, titulo: 'Visita propia', fechaProgramada: cuando(0, 9).iso, incluyeLider: true });
    await brigada.seguimiento({ idPropuesta: p.id, titulo: 'Visita ajena', fechaProgramada: cuando(0, 10).iso, incluyeLider: false });
    await entrarComo(page, p.lider!.documento);

    await abrirCalendario(page);

    await expect(page.getByText('Seguimientos de sus propuestas en los que está involucrado')).toBeVisible();
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Visita propia/ })).toHaveCount(1);
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Visita ajena/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Programar seguimiento a una propuesta' })).toHaveCount(0);
  });

  test('UI-CAL-07 · un colaborador sin propuestas entra al calendario y lo ve vacío, sin botón para programar', async ({ page, m }) => {
    await entrarComo(page, m.libre().documento);

    await abrirCalendario(page);

    await expect(page.getByText('Seguimientos de sus propuestas en los que está involucrado')).toBeVisible();
    await expect(page.getByRole('gridcell').getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Programar seguimiento a una propuesta' })).toHaveCount(0);
  });
});
