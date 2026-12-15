import { expect, test } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, aviso, cerrarPropuesta, comoApi, CORREO, dato, dmPara, E, entrarComo, estado, fila, fuente, poner, reiniciar, slack,
  slackFallan, SUGIERE, tarjetaDecisiones, tarjetaLinea
} from './apoyo';

/** UI-SLK / UI-FUE · los avisos por Slack que deja cada acción y cómo se comporta la aplicación cuando una fuente falla. */
test.describe('Avisos por Slack y fuentes de datos', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  test('UI-SLK-01 · la primera decisión avisa al líder (sin datos del autor) y al responsable, pero no a quien actuó', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar, actividad: 'Pegar datos a mano' }]);
    await entrarComo(page, E.brigada2);
    await abrirDetalle(page, 150);
    // El responsable por balanceo será Brigada Uno; Brigada Dos solo actúa.
    await page.locator('#dec-brigada').selectOption({ label: 'Eliminar' });
    await page.locator('.input-group', { has: page.locator('#dec-brigada') }).getByRole('button', { name: 'Registrar' }).click();
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');

    const mensajes = await slack(request);
    const alLider = dmPara(mensajes, CORREO.lider1);
    expect(alLider).toHaveLength(1);
    expect(alLider[0].texto).toContain('#150');
    expect(alLider[0].texto).toContain('Pegar datos a mano');
    expect(alLider[0].texto).toContain('/propuesta/150');
    expect(alLider[0].texto).not.toContain('Autora Reservada');
    expect(alLider[0].texto).not.toContain(E.autor1);
    expect(dmPara(mensajes, CORREO.brigada2)).toHaveLength(0);
    expect(dmPara(mensajes, CORREO.autor1)).toHaveLength(0);
  });

  test('UI-SLK-02 · la decisión final avisa al autor (sin enlace ni nombres), al líder y al responsable', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.simplificar }]);
    await (await comoApi(request, E.brigada1)).decisionBrigada(150, 'eliminar');
    await entrarComo(page, E.lider1);
    await abrirDetalle(page, 150);

    await page.locator('#dec-lider').selectOption({ label: 'Eliminar' });
    await page.locator('.input-group', { has: page.locator('#dec-lider') }).getByRole('button', { name: 'Registrar' }).click();
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Eliminar');

    const mensajes = await slack(request);
    const alAutor = dmPara(mensajes, CORREO.autor1).map(m => m.texto).join('\n');
    expect(alAutor).toContain('decisión final');
    expect(alAutor).not.toContain('/propuesta/');
    expect(alAutor).not.toContain('Brigada Uno');
    expect(dmPara(mensajes, CORREO.brigada1).map(m => m.texto).join('\n')).toContain('Concordaron: brigada y líder');
    expect(dmPara(mensajes, CORREO.brigada1).map(m => m.texto).join('\n')).toContain('/propuesta/150');
  });

  test('UI-SLK-03 · el cierre manual avisa con las personas y las horas registradas', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');
    const brigada = await comoApi(request, E.brigada1);
    await brigada.impacto(150, 4, 16);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await cerrarPropuesta(page);
    await expect(page.locator('app-badge-estado').first()).toContainText('Cerrada');

    const textos = (await slack(request)).map(m => m.texto).join('\n');
    expect(textos).toContain('4');
    expect(textos).toContain('16');
    expect(textos).toContain('cerr');
  });

  test('UI-SLK-04 · un líder sin correo no recibe el aviso: la línea de tiempo lo registra como fallido y la acción se completa', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor3, camino: SUGIERE.eliminar }]);     // su jefe es Lider Dos (sin correo)
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await page.locator('#dec-brigada').selectOption({ label: 'Eliminar' });
    await page.locator('.input-group', { has: page.locator('#dec-brigada') }).getByRole('button', { name: 'Registrar' }).click();

    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
    await expect(tarjetaLinea(page).locator('li.slack-fallida')).toHaveCount(1);
    await expect(tarjetaLinea(page).locator('li.slack-fallida')).toContainText('Aviso por Slack');
    expect((await slack(request)).map(m => m.texto).join('\n')).not.toContain('líder');
  });

  test('UI-SLK-05 · si Slack falla, la acción igual se completa y el aviso queda «fallido» sin mostrar correos', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await slackFallan(request, [CORREO.lider1]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await page.locator('#dec-brigada').selectOption({ label: 'Eliminar' });
    await page.locator('.input-group', { has: page.locator('#dec-brigada') }).getByRole('button', { name: 'Registrar' }).click();

    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
    await expect(tarjetaLinea(page).locator('li.slack-fallida')).toHaveCount(1);
    await expect(page.locator('body')).not.toContainText('@ejemplo.invalid');
    await expect(aviso(page)).toHaveCount(0);
  });

  test('UI-FUE-01 · sin acceso al formulario ni caché, el backlog avisa y no se crea nada; al volver la fuente, se recupera', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await fuente(request, { caida: true });
    await entrarComo(page, E.brigada1);
    await page.goto('/backlog');

    await expect(page.locator('.alert-warning')).toBeVisible();
    await expect(fila(page, 150)).toHaveCount(0);
    expect(await estado(request)).toMatchObject({ fichas: 0, eventos: 0 });

    await fuente(request, { caida: false });
    await page.getByRole('button', { name: 'Actualizar desde el formulario' }).click();
    await expect(fila(page, 150)).toBeVisible();
  });

  test('UI-FUE-02 · con el último corte vencido se sigue trabajando y el backlog y el detalle avisan «datos de la última lectura»', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await fuente(request, { desactualizada: true });
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    await expect(page.getByText('se muestran los datos de la última lectura')).toBeVisible();
    await expect(fila(page, 150)).toBeVisible();

    await abrirDetalle(page, 150);
    await expect(page.getByText('el contenido es de la última lectura')).toBeVisible();
    await page.locator('#dec-brigada').selectOption({ label: 'Eliminar' });
    await page.locator('.input-group', { has: page.locator('#dec-brigada') }).getByRole('button', { name: 'Registrar' }).click();
    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
  });

  test('UI-FUE-03 · «Actualizar desde el formulario» vuelve a leer la fuente y trae las respuestas nuevas', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    await expect(fila(page, 151)).toHaveCount(0);

    await poner(request, [{ id: 151, autor: E.autor2, camino: SUGIERE.simplificar }]);   // llega una respuesta nueva al formulario
    await page.getByRole('button', { name: 'Actualizar desde el formulario' }).click();

    await expect(fila(page, 151)).toBeVisible();
    expect(await estado(request)).toMatchObject({ fichas: 0, eventos: 0 });   // actualizar la fuente no crea fichas ni eventos
  });
});
