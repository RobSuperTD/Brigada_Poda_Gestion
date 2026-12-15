import { expect, Page } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, cambiarA, cerrarPropuesta, comoApi, confirmarResponsable, elegirPersona, dato, decidirBrigada, decidirLider, entrarComo, estado, fila, reiniciar, test,
  tarjetaDecisiones, tarjetaLider, tarjetaLinea
} from './apoyo';

/**
 * UI-SLK / UI-FUE · los avisos por Slack y la fuente del formulario, con Slack y Snowflake reales. Los DM salen de verdad al buzón de
 * `Slack:CorreoPruebas` (nunca a las personas de las propuestas); lo que se verifica es lo que deja la aplicación en la línea de tiempo.
 */
test.describe('Avisos por Slack y fuentes de datos', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  const avisos = (page: Page) => tarjetaLinea(page).locator('.linea li', { hasText: 'Aviso por Slack' });

  test('UI-SLK-01 · asignar el responsable avisa al responsable y, como la ficha se crea con su líder, también al líder; los avisos quedan «enviados»', async ({ page, m }) => {
    const p = m.uno({ camino: 'eliminar', conCorreo: true });
    const [responsable, actor] = m.porDocumento;
    test.skip(!m.tieneCorreo(responsable.documento), 'El primer miembro de la brigada no tiene correo en la fuente de personas.');
    await entrarComo(page, actor.documento);
    await abrirDetalle(page, p.id);

    await elegirPersona(page, page.locator('#resp'), responsable.nombre);
    await confirmarResponsable(page, 'Asignar');
    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText(responsable.nombre);

    await expect(avisos(page).filter({ hasText: '(brigada)' })).toContainText('enviado');
    await expect(avisos(page).filter({ hasText: '(líder)' })).toContainText('enviado');
    await expect(avisos(page)).toHaveCount(2);
    await expect(page.locator('body')).not.toContainText('@');
  });

  test('UI-SLK-02 · la decisión final avisa a los tres: el autor, el líder y el responsable, todos «enviados»', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar', conCorreo: true });
    const responsable = m.porDocumento[0];
    test.skip(!m.tieneCorreo(responsable.documento), 'El primer miembro de la brigada no tiene correo en la fuente de personas.');
    await (await comoApi(request, m.b1.documento)).responsable(p.id, responsable.documento);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    await decidirBrigada(page, 'Simplificar');
    const antes = await avisos(page).count();

    await cambiarA(page, p.lider!.documento);
    await abrirDetalle(page, p.id);
    await decidirLider(page, 'Simplificar');                      // coincide con la brigada: decisión final
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Simplificar');
    await cambiarA(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await expect(avisos(page)).toHaveCount(antes + 3);
    for (const parte of ['(autor)', '(líder)', '(brigada)']) {
      await expect(avisos(page).filter({ hasText: parte }).first()).toBeVisible();
    }
    await expect(avisos(page).filter({ hasText: 'fallid' })).toHaveCount(0);
  });

  test('UI-SLK-05 · pedir aclarar el procedimiento avisa al líder y al responsable, pero no al autor', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar', conCorreo: true });
    const responsable = m.porDocumento[0];
    test.skip(!m.tieneCorreo(responsable.documento), 'El primer miembro de la brigada no tiene correo en la fuente de personas.');
    await (await comoApi(request, m.b1.documento)).responsable(p.id, responsable.documento);
    await entrarComo(page, m.porDocumento[1].documento);
    await abrirDetalle(page, p.id);
    const antes = await avisos(page).count();

    await decidirBrigada(page, 'Aclarar procedimiento');
    await expect(page.getByText('Pendiente de confirmación')).toBeVisible();

    await expect(avisos(page)).toHaveCount(antes + 2);
    await expect(avisos(page).filter({ hasText: '(autor)' })).toHaveCount(0);
  });

  test('UI-SLK-03 · el cierre manual deja un aviso más en la línea de tiempo', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar', conCorreo: true });
    const brigada = await comoApi(request, m.b1.documento);
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'eliminar');
    await brigada.impacto(p.id, 4, 16);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    const antes = await avisos(page).count();

    await cerrarPropuesta(page);
    await expect(page.locator('app-badge-estado').first()).toContainText('Cerrada');

    await expect(async () => expect(await avisos(page).count()).toBeGreaterThan(antes)).toPass();
  });

  test('UI-SLK-04 · un líder sin correo no recibe el aviso: la línea de tiempo lo registra como fallido y la acción se completa', async ({ page, m }) => {
    test.skip(!m.hay({ conCorreo: false }), 'La fuente real no tiene hoy ninguna propuesta cuyo líder esté sin correo.');
    const p = m.uno({ conCorreo: false });
    await entrarComo(page, m.b2.documento);
    await abrirDetalle(page, p.id);

    await decidirBrigada(page, 'Eliminar');

    await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');
    await expect(tarjetaLinea(page).locator('li.slack-fallida')).toHaveCount(1);
    await expect(tarjetaLinea(page).locator('li.slack-fallida')).toContainText('Aviso por Slack');
  });

  test('UI-FUE-01 · el backlog muestra la fuente al día: sin aviso de «última lectura» y con todas las respuestas', async ({ page, m }) => {
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);

    await expect(page.getByText('se muestran los datos de la última lectura')).toHaveCount(0);
    await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Propuestas' })).toContainText(String(m.props.length));
  });

  test('UI-FUE-02 · «Actualizar desde el formulario» vuelve a leer la fuente y no crea fichas ni eventos', async ({ page, request, m }) => {
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);

    await page.getByRole('button', { name: 'Actualizar desde el formulario' }).click();

    await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Propuestas' })).toContainText(String(m.props.length));
    await expect(page.locator('.swal2-popup')).toHaveCount(0);
    expect(await estado(request)).toMatchObject({ fichas: 0, eventos: 0 });
    await expect(fila(page, m.props[0].id).or(page.locator('tbody tr').first())).toBeVisible();
  });
});
