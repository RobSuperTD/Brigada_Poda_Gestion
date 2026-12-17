import { expect, Page } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, cerrarPropuesta, comoApi, conDecisionFinal, confirmarModal, dato, entrarComo, eventoVisible, fila, llenarImpacto, modal, pasarASeguimiento, reiniciar, test,
  tarjetaDecisiones, tarjetaImpacto
} from './apoyo';

/** UI-CIE · personas y horas/mes antes de cerrar, y el cierre en un solo paso. */
test.describe('Impacto y cierre', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  const estadoDe = (page: Page) => page.locator('app-badge-estado').first();

  test('UI-CIE-01 · para cerrar hacen falta las personas afectadas y las horas al mes por persona; con ellas la propuesta se cierra', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    await expect(tarjetaImpacto(page)).toContainText('Para cerrar hacen falta las personas afectadas y las horas al mes por persona');

    // Sin impacto: los campos están a la vista y el cierre queda deshabilitado, con su motivo.
    await expect(tarjetaImpacto(page).getByLabel('Personas afectadas')).toBeEnabled();
    await expect(tarjetaImpacto(page).getByLabel('Horas al mes por persona')).toBeEnabled();
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toBeDisabled();
    await expect(estadoDe(page)).toContainText('En seguimiento');   // la decisión final «Eliminar» lleva a seguimiento

    await llenarImpacto(page, '3', '12.5');
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toBeEnabled();
    await expect(tarjetaImpacto(page)).toContainText('37.5 h/mes en total');

    await cerrarPropuesta(page);

    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(page.locator('.estado-panel')).toContainText('Cerrada el');
    await expect(eventoVisible(page, 'Impacto registrado')).toBeVisible();
    await expect(eventoVisible(page, 'Cerrada')).toBeVisible();
  });

  test('UI-CIE-02 · un impacto inválido (cero personas o cero horas) no habilita el cierre', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await llenarImpacto(page, '0', '5');
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toBeDisabled();   // el impacto inválido no habilita el cierre

    await llenarImpacto(page, '3', '0');
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toBeDisabled();
  });

  test('UI-CIE-03 · el impacto se puede corregir antes de cerrar y se registra una sola vez al cerrar', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await llenarImpacto(page, '2', '8');
    await llenarImpacto(page, '5', '20');
    await expect(tarjetaImpacto(page).getByLabel('Horas al mes por persona')).toHaveValue('20');

    await cerrarPropuesta(page);

    await expect(page.locator('.linea li', { hasText: 'Impacto registrado' })).toHaveCount(1);
    await expect(eventoVisible(page, 'Impacto registrado')).toContainText('20');
  });

  test('UI-CIE-07 · al cerrar se registran los valores escritos, sin guardar antes', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await llenarImpacto(page, '4', '9');
    await tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' }).click();
    await expect(modal(page)).toContainText('Impacto: 4 persona(s) afectadas × 9 h/mes por persona = 36 h/mes en total.');
    await expect(modal(page)).toContainText('Al cerrar la propuesta se registra el impacto y los seguimientos pendientes se cancelan.');
    await confirmarModal(page, 'Cerrar propuesta');

    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(eventoVisible(page, 'Impacto registrado')).toBeVisible();
  });

  test('UI-CIE-09 · el cierre advierte de los seguimientos programados que se cancelan', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await (await comoApi(request, m.b1.documento)).seguimiento({ idPropuesta: p.id, titulo: 'Llamar a producción', fechaProgramada: new Date(Date.now() + 86_400_000).toISOString() });
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await llenarImpacto(page, '2', '6');
    await tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' }).click();

    await expect(modal(page)).toContainText('Se cancelarán 1 seguimientos programados al cerrar');
    await expect(modal(page)).toContainText('Llamar a producción');
    await confirmarModal(page, 'Cerrar propuesta');

    await expect(estadoDe(page)).toContainText('Cerrada');
    await expect(tarjetaImpacto(page)).toHaveCount(0);      // una propuesta cerrada ya no se vuelve a abrir
  });

  test('UI-CIE-08 · «Pasar a seguimiento» saca la propuesta de «En proceso» y habilita el cierre', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    await conDecisionFinal(request, p);          // el líder decide lo mismo que el autor: «En proceso»
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await expect(estadoDe(page)).toContainText('En proceso');
    await expect(tarjetaImpacto(page)).toHaveCount(0);              // el bloque «Impacto y cierre» solo existe en «En seguimiento»

    await pasarASeguimiento(page);

    await expect(estadoDe(page)).toContainText('En seguimiento');
    await expect(tarjetaImpacto(page).getByLabel('Personas afectadas')).toBeEnabled();
    await llenarImpacto(page, '2', '6');
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toBeEnabled();
  });

  test('UI-CIE-04 · antes de la decisión final no hay bloque «Impacto y cierre»', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    await (await comoApi(request, m.b1.documento)).decisionBrigada(p.id, 'eliminar');
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await expect(tarjetaImpacto(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cerrar propuesta' })).toHaveCount(0);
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
    await brigada.cerrar(p.id, 3, 12);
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
