import { expect, test } from '@playwright/test';
import { aviso, elegir,
  abrirBacklog, abrirDetalle, cambiarA, comoApi, CORREO, dato, dmPara, E, entrarComo, etiquetasDeLinea, eventoVisible, fila, poner, reiniciar, slack,
  SUGIERE, tarjetaLider, tarjetaLinea, tarjetaProyecto, tarjetaSeguimientos
} from './apoyo';

/** UI-RES / UI-PRY / UI-SEG / UI-EVT · lo que la brigada gestiona en el detalle de una propuesta. */
test.describe('Gestión de la propuesta', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  // ------------------------------------------------------------------------------------------------ responsable

  test('UI-RES-01 · el responsable se reparte por balanceo: quien tenga menos propuestas activas', async ({ page, request }) => {
    await poner(request, [150, 151, 152, 153].map(id => ({ id, autor: E.autor1, camino: SUGIERE.eliminar })));
    const brigada = await comoApi(request, E.brigada1);
    for (const id of [150, 151, 152, 153]) await brigada.decisionBrigada(id, 'eliminar');

    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    await expect(fila(page, 150)).toContainText('Brigada Uno');
    await expect(fila(page, 151)).toContainText('Brigada Dos');
    await expect(fila(page, 152)).toContainText('Brigada Tres');
    await expect(fila(page, 153)).toContainText('Brigada Uno');
  });

  test('UI-RES-02 · cualquier miembro reasigna el responsable a otro miembro: queda en la línea de tiempo y se avisa por Slack', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.brigada1)).decisionBrigada(150, 'eliminar');   // responsable: Brigada Uno
    await entrarComo(page, E.brigada2);
    await abrirDetalle(page, 150);
    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Brigada Uno');

    await page.getByLabel('Reasignar el responsable').selectOption({ label: 'Brigada Tres' });
    await page.getByRole('button', { name: 'Reasignar' }).click();

    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Brigada Tres');
    await expect(page.locator('.linea li', { hasText: 'Responsable asignado' })).toHaveCount(2);
    await expect(page.locator('.linea li', { hasText: 'Responsable asignado' }).first()).toContainText('Brigada Dos');
    const mensajes = dmPara(await slack(request), CORREO.brigada3);
    expect(mensajes).toHaveLength(1);
    expect(mensajes[0].texto).toContain('responsable');
  });

  test('UI-RES-03 · el desplegable de responsable lista solo a los miembros de la brigada', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    const opciones = await page.locator('#resp option').allTextContents();

    expect(opciones.map(o => o.trim())).toEqual(['Elegir miembro…', 'Brigada Uno', 'Brigada Dos', 'Brigada Tres']);
    await expect(page.getByRole('button', { name: 'Reasignar' })).toBeDisabled();
  });

  test('UI-RES-04 · si la primera acción es reasignar el responsable, se respeta y no hay balanceo', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await page.getByLabel('Reasignar el responsable').selectOption({ label: 'Brigada Tres' });
    await page.getByRole('button', { name: 'Reasignar' }).click();

    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Brigada Tres');
    await expect(page.locator('.linea li', { hasText: 'Responsable asignado' })).toHaveCount(1);
  });

  // ------------------------------------------------------------------------------------------------ proyecto

  test('UI-PRY-01 · asociar un proyecto de brigada deja el líder como está y el backlog muestra el proyecto', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.brigada1)).crearProyecto('Taller semanal', 'brigada', E.lider3);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await elegir(page.locator('#proyecto'), 'Taller semanal');
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();

    await expect(page.locator('#proyecto')).toContainText('Taller semanal');
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Uno');
    await expect(eventoVisible(page, 'Proyecto asociado')).toBeVisible();
    await abrirBacklog(page);
    await expect(fila(page, 150)).toContainText('Taller semanal');
  });

  test('UI-PRY-02 · asociar un proyecto organizacional con líder cambia el líder y avisa al nuevo', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.simplificar }]);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');
    await (await comoApi(request, E.brigada1)).crearProyecto('Macro Ahorro', 'organizacional', E.lider3);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await elegir(page.locator('#proyecto'), 'Macro Ahorro');
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();

    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Tres');
    await expect(eventoVisible(page, 'Decisión del líder descartada')).toBeVisible();
    expect(dmPara(await slack(request), CORREO.lider3)).toHaveLength(1);

    await cambiarA(page, E.lider1);
    await page.goto('/propuesta/150');
    await expect(page.locator('.alert-warning')).toBeVisible();
  });

  test('UI-PRY-03 · una propuesta tiene un solo proyecto: otro reemplaza al anterior y «Sin proyecto» lo quita', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    const api = await comoApi(request, E.brigada1);
    await api.crearProyecto('Proyecto uno', 'brigada', E.lider3);
    await api.crearProyecto('Proyecto dos', 'brigada', E.lider3);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await elegir(page.locator('#proyecto'), 'Proyecto uno');
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.linea li', { hasText: 'Proyecto asociado' })).toHaveCount(1);

    await elegir(page.locator('#proyecto'), 'Proyecto dos');
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.linea li', { hasText: 'Proyecto desasociado' })).toHaveCount(1);
    await expect(page.locator('.linea li', { hasText: 'Proyecto asociado' })).toHaveCount(2);

    await page.locator('#proyecto').selectOption({ label: 'Sin proyecto' });
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.linea li', { hasText: 'Proyecto desasociado' })).toHaveCount(2);
  });

  test('UI-PRY-04 · con decisión final un proyecto organizacional con otro líder se rechaza con un aviso', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');   // decisión final
    await (await comoApi(request, E.brigada1)).crearProyecto('Macro Ahorro', 'organizacional', E.lider3);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await elegir(page.locator('#proyecto'), 'Macro Ahorro');
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();

    await expect(page.locator('.swal2-popup')).toContainText('decisión final');
    await page.locator('.swal2-popup').getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Uno');
  });

  // ------------------------------------------------------------------------------------------------ seguimientos

  test('UI-SEG-01 · la brigada programa un seguimiento en el detalle y lo marca como realizado', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada2);
    await abrirDetalle(page, 150);
    await expect(tarjetaSeguimientos(page)).toContainText('No hay seguimientos programados');

    await page.locator('#seg-titulo').fill('Llamar al área de producción');
    await page.locator('#seg-fecha').fill('2026-12-22T15:00');
    await page.getByRole('button', { name: 'Programar' }).click();

    await expect(tarjetaSeguimientos(page)).toContainText('Llamar al área de producción');
    await expect(tarjetaSeguimientos(page)).toContainText('Brigada Dos');
    await expect(tarjetaSeguimientos(page).locator('app-badge-estado')).toContainText('Programado');
    await expect(eventoVisible(page, 'Seguimiento programado')).toBeVisible();

    await tarjetaSeguimientos(page).getByRole('button', { name: 'Realizado' }).click();
    await aviso(page).getByRole('button', { name: 'Marcar realizado' }).click();

    await expect(tarjetaSeguimientos(page).locator('app-badge-estado')).toContainText('Realizado');
    await expect(tarjetaSeguimientos(page).getByRole('button', { name: 'Realizado' })).toHaveCount(0);
    await expect(eventoVisible(page, 'Seguimiento realizado')).toBeVisible();
  });

  test('UI-SEG-02 · un seguimiento puede cancelarse y el responsable puede ser otro miembro de la brigada', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await page.locator('#seg-titulo').fill('Revisar el avance');
    await page.locator('#seg-fecha').fill('2026-12-23T10:00');
    await page.locator('#seg-resp').selectOption({ label: 'Brigada Tres' });
    await page.getByRole('button', { name: 'Programar' }).click();
    await expect(tarjetaSeguimientos(page)).toContainText('Brigada Tres');

    await tarjetaSeguimientos(page).getByRole('button', { name: 'Cancelar' }).click();
    await aviso(page).getByRole('button', { name: 'Cancelar seguimiento' }).click();

    await expect(tarjetaSeguimientos(page).locator('app-badge-estado')).toContainText('Cancelado');
    await expect(eventoVisible(page, 'Seguimiento cancelado')).toBeVisible();
  });

  test('UI-SEG-03 · el líder no ve el formulario de seguimientos ni los eventos de seguimiento', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.brigada1)).seguimiento({ idPropuesta: 150, titulo: 'Interno', fechaProgramada: '2026-12-22T15:00:00Z' });
    await entrarComo(page, E.lider1);
    await abrirDetalle(page, 150);

    await expect(page.locator('#seg-titulo')).toHaveCount(0);
    await expect(page.locator('.linea li', { hasText: 'Seguimiento' })).toHaveCount(0);
  });

  // ------------------------------------------------------------------------------------------------ línea de tiempo

  test('UI-EVT-01 · los comentarios internos quedan en la línea de tiempo de la brigada y el líder no los ve', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);
    const comentar = page.getByRole('button', { name: 'Comentar' });
    await expect(comentar).toBeDisabled();

    await page.getByLabel('Comentario interno').fill('Revisar con calidad antes de decidir.');
    await comentar.click();

    await expect(eventoVisible(page, 'Revisar con calidad antes de decidir.')).toBeVisible();
    await expect(page.getByLabel('Comentario interno')).toHaveValue('');

    await cambiarA(page, E.lider1);
    await abrirDetalle(page, 150);
    await expect(page.locator('.linea')).not.toContainText('Revisar con calidad');
    await expect(page.getByLabel('Comentario interno')).toHaveCount(0);
  });

  test('UI-EVT-02 · la línea de tiempo cuenta toda la vida de la propuesta, en orden, con quién hizo cada cosa', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'simplificar');
    const brigada = await comoApi(request, E.brigada1);
    await brigada.decisionBrigada(150, 'eliminar');
    await (await comoApi(request, E.brigada2)).decisionBrigada(150, 'simplificar');
    await brigada.impacto(150, 3, 12);
    await brigada.cerrar(150);

    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    const etiquetas = (await etiquetasDeLinea(page)).filter(e => e !== 'Aviso por Slack').reverse();   // lo más reciente va arriba
    expect(etiquetas).toEqual([
      'Ingresada desde el formulario', 'Responsable asignado', 'Líder asignado', 'Decisión del líder',
      'Decisión de la brigada', 'Decisión de la brigada', 'Decisión final', 'Impacto registrado', 'Cerrada'
    ]);
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Decisión del líder' })).toContainText('Lider Uno');
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Ingresada desde el formulario' })).toContainText('Sistema');
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Cerrada' })).toContainText('Brigada Uno');
  });
});
