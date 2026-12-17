import { expect, Page } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, abrirGestionarDecisiones, aviso, cambiarA, comoApi, conDecisionFinal, dato, decidirBrigada, decidirLider,
  entrarComo, eventoVisible, fila, llenarDecisionLider, reiniciar, test, tarjetaDecisiones, tarjetaImpacto, tarjetaLinea, confirmarModal, modal
} from './apoyo';

/** UI-DEC · las decisiones (usuario, brigada, líder), la decisión final y los bloqueos. */
test.describe('Decisiones', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  const estadoDe = (page: Page) => page.locator('app-badge-estado').first();

  test('UI-DEC-01 · la brigada decide desde el detalle: pasa a «En revisión» y la línea de tiempo lo registra', async ({ page, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    await expect(estadoDe(page)).toContainText('Nueva');

    await decidirBrigada(page, 'Eliminar');

    await expect(estadoDe(page)).toContainText('En revisión');
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('—');
    await expect(eventoVisible(page, 'Decisión de la brigada')).toBeVisible();
  });

  test('UI-DEC-02 · el líder derivado decide desde «Gestionar decisiones» sobre una propuesta sin ficha y queda la decisión final', async ({ page, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await entrarComo(page, p.lider!.documento);
    await abrirGestionarDecisiones(page);
    await expect(fila(page, p.id)).toContainText(p.actividad.slice(0, 40));
    await expect(fila(page, p.id).locator('app-badge-estado')).toContainText('Nueva');

    await fila(page, p.id).getByRole('button', { name: 'Decidir' }).click();
    await expect(modal(page)).toContainText('No meniones al autor de la propuesta');
    await llenarDecisionLider(page, 'Eliminar');

    await expect(fila(page, p.id).locator('app-badge-estado')).toContainText('En seguimiento');
    await expect(fila(page, p.id)).toContainText('Eliminar');
  });

  test('UI-DEC-03 · el líder decide desde el detalle («Mi decisión como líder») y ve el resultado', async ({ page, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    await entrarComo(page, p.lider!.documento);
    await abrirDetalle(page, p.id);
    await expect(page.getByText('Mi decisión como líder')).toBeVisible();

    await decidirLider(page, 'Eliminar');

    await expect(estadoDe(page)).toContainText('En revisión');
    await expect(dato(tarjetaDecisiones(page), 'Decisión del líder')).toContainText('Eliminar');
  });

  test('UI-DEC-04 · si brigada y líder coinciden aparece la decisión final y las decisiones quedan bloqueadas', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'eliminar');
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await decidirBrigada(page, 'Eliminar');

    await expect(estadoDe(page)).toContainText('En seguimiento');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Eliminar');
    await expect(page.getByText('Ya hay decisión final: las decisiones están bloqueadas')).toBeVisible();
    await expect(page.locator('#dec-brigada')).toHaveCount(0);
    await expect(eventoVisible(page, 'Decisión final')).toBeVisible();
  });

  test('UI-DEC-05 · con decisión final el líder tampoco puede cambiar la suya', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, p.lider!.documento);
    await abrirDetalle(page, p.id);

    await expect(page.getByText('Ya hay decisión final: las decisiones están bloqueadas')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Decidir', exact: true })).toHaveCount(0);
  });

  test('UI-DEC-06 · mientras no hay decisión final se puede cambiar la decisión y el historial lo muestra', async ({ page, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await decidirBrigada(page, 'Eliminar');
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
    await decidirBrigada(page, 'Mantener');

    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Mantener');
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Decisión de la brigada' })).toHaveCount(2);
  });

  test('UI-DEC-07 · aclarar procedimiento es neutral: no queda pendiente y se puede cambiar mientras no haya decisión final', async ({ page, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await decidirBrigada(page, 'Aclarar procedimiento');

    await expect(page.getByText('Pendiente de confirmación')).toHaveCount(0);
    await expect(estadoDe(page)).not.toContainText('En proceso');
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Aclarar procedimiento');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('—');
    await expect(page.getByLabel('Confirmación')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Confirmar', exact: true })).toHaveCount(0);

    // Quien la puso también puede cambiarla.
    await decidirBrigada(page, 'Mantener');
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Mantener');

    // Y otro miembro de la brigada también.
    await cambiarA(page, m.b2.documento);
    await abrirDetalle(page, p.id);
    await decidirBrigada(page, 'Eliminar');
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('—');
  });

  test('UI-DEC-08 · «Aclarar procedimiento» no bloquea: la brigada la cambia por «Mantener» y la propuesta pasa a seguimiento', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'mantener' });
    await (await comoApi(request, m.b1.documento)).decisionBrigada(p.id, 'aclarar_procedimiento');
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'mantener');
    await entrarComo(page, m.b2.documento);
    await abrirDetalle(page, p.id);

    await decidirBrigada(page, 'Mantener');

    await expect(estadoDe(page)).toContainText('En seguimiento');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Mantener');
    await expect(tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' })).toBeEnabled();   // «Mantener» no pide impacto
  });

  test('UI-DEC-09 · brigada y líder coinciden en «Mantener»: la propuesta pasa a seguimiento y se crea el seguimiento', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'mantener');
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await decidirBrigada(page, 'Mantener');

    await expect(estadoDe(page)).toContainText('En seguimiento');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Mantener');
  });

  test('UI-DEC-10 · tabla de decisión: cada combinación de usuario, brigada y líder da el estado y la decisión final esperados', async ({ page, request, m }) => {
    // U = lo que sugirió el autor (simplificar) y X = otra decisión. [brigada decide, líder decide, estado que muestra, decisión final que muestra]
    const filasDeLaTabla: [string | null, string | null, string, string][] = [
      [null, 'simplificar', 'En proceso', 'Simplificar'],                 // líder = usuario, sin la brigada
      ['simplificar', null, 'En revisión', '—'],                          // sin líder no hay decisión final
      ['eliminar', 'eliminar', 'En seguimiento', 'Eliminar'],             // brigada = líder; el usuario no pesa
      ['eliminar', 'simplificar', 'En proceso', 'Simplificar'],           // líder y usuario prevalecen
      ['simplificar', 'eliminar', 'En revisión', '—'],                    // usuario y brigada no bastan sin el líder
      ['aclarar_procedimiento', 'simplificar', 'En proceso', 'Simplificar'],   // «aclarar» es neutral: no bloquea al líder
      ['mantener', 'simplificar', 'En proceso', 'Simplificar'],           // la brigada pedía mantener y no se mantiene
      ['mantener', 'eliminar', 'En revisión', '—'],
      ['mantener', 'mantener', 'En seguimiento', 'Mantener']
    ];
    const props = m.tomar(filasDeLaTabla.length, { camino: 'simplificar' });
    const brigada = await comoApi(request, m.b1.documento);
    for (const [i, [porBrigada, porLider]] of filasDeLaTabla.entries()) {
      if (porBrigada) await brigada.decisionBrigada(props[i].id, porBrigada);
      if (porLider) await (await comoApi(request, props[i].lider!.documento)).decisionLider(props[i].id, porLider);
    }

    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    for (const [i, [, , estado, final]] of filasDeLaTabla.entries()) {
      await page.getByLabel('Buscar en el backlog').fill(String(props[i].id));
      const celda = fila(page, props[i].id);
      await expect(celda.locator('app-badge-estado').first(), `estado de la fila ${i + 1} de la tabla`).toContainText(estado);
      await expect(celda.locator('td').nth(9), `decisión final de la fila ${i + 1}`).toContainText(final);
    }
  });

  test('UI-DEC-11 · el líder no ve la decisión de la brigada ni al autor en el detalle', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await (await comoApi(request, m.b1.documento)).decisionBrigada(p.id, 'simplificar');
    await entrarComo(page, p.lider!.documento);
    await abrirDetalle(page, p.id);

    await expect(page.getByText('Decisión de la brigada')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(p.autor.nombre);
    await expect(page.locator('body')).not.toContainText(p.autor.documento);
    await expect(page.getByText('Responsable de la brigada')).toHaveCount(0);
  });

  test('UI-DEC-12 · una decisión no permitida muestra el motivo en un aviso y no cambia nada', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    // Mientras la brigada decide, el líder deja la decisión final (coincide con el autor).
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'eliminar');

    await decidirBrigada(page, 'Simplificar');

    await expect(aviso(page)).toBeVisible();
    await expect(aviso(page)).toContainText('decisión final');
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Eliminar');
  });
});
