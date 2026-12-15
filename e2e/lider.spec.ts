import { expect, test } from '@playwright/test';
import { cambiarLider,
  abrirBacklog, abrirDetalle, abrirMisDecisiones, cambiarA, comoApi, conDecisionFinal, dato, decidirLider, dmPara, CORREO, E, entrarComo, eventoVisible,
  buscadorDeLider, fila, filas, organizacion, poner, reiniciar, slack, SUGIERE, tarjetaLider
} from './apoyo';

/** UI-LID · el líder: lo que ve en «Mis decisiones», el anonimato y cómo la brigada lo cambia. */
test.describe('Líder', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  test('UI-LID-01 · «Mis decisiones» lista solo las propuestas del líder, incluso las derivadas sin ficha', async ({ page, request }) => {
    await poner(request, [
      { id: 100, autor: E.autor1, camino: SUGIERE.eliminar },
      { id: 101, autor: E.autor2, camino: SUGIERE.simplificar },
      { id: 102, autor: E.autor3, camino: SUGIERE.eliminar }
    ]);

    await entrarComo(page, E.lider1);
    await abrirMisDecisiones(page);
    await expect(filas(page)).toHaveCount(2);
    await expect(fila(page, 100)).toBeVisible();
    await expect(fila(page, 101)).toBeVisible();
    await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Pendientes de mi decisión' })).toContainText('2');

    await cambiarA(page, E.lider2);
    await abrirMisDecisiones(page);
    await expect(filas(page)).toHaveCount(1);
    await expect(fila(page, 102)).toBeVisible();
  });

  test('UI-LID-02 · un colaborador que no es líder de nada ve «Mis decisiones» vacía', async ({ page, request }) => {
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.eliminar }]);

    await entrarComo(page, E.colaborador);
    await abrirMisDecisiones(page);

    await expect(filas(page)).toHaveCount(0);
    await expect(page.getByText('Sin decisiones pendientes')).toBeVisible();
  });

  test('UI-LID-03 · anonimato: el líder no ve al autor ni al responsable en la lista, el detalle ni la línea de tiempo', async ({ page, request }) => {
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.eliminar, actividad: 'Pegar datos a mano' }]);
    await (await comoApi(request, E.brigada2)).decisionBrigada(100, 'simplificar');   // crea la ficha: responsable y eventos

    await entrarComo(page, E.lider1);
    await abrirMisDecisiones(page);
    await expect(page.locator('thead')).not.toContainText(/autor|responsable/i);
    await expect(page.locator('body')).not.toContainText('Autora Reservada Uno');
    await expect(page.locator('body')).not.toContainText(E.autor1);

    await abrirDetalle(page, 100);
    await expect(page.locator('body')).not.toContainText('Autora Reservada Uno');
    await expect(page.locator('body')).not.toContainText(E.autor1);
    await expect(page.getByText('Responsable de la brigada')).toHaveCount(0);
    await expect(page.locator('.linea')).not.toContainText('Responsable asignado');
    await expect(page.locator('.linea')).not.toContainText('Brigada Dos');
  });

  test('UI-LID-04 · el líder solo ve en su línea de tiempo los eventos que le corresponden', async ({ page, request }) => {
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.eliminar }]);
    const brigada = await comoApi(request, E.brigada2);
    await brigada.decisionBrigada(100, 'simplificar');
    await brigada.comentar(100, 'Nota interna de la brigada.');
    await entrarComo(page, E.lider1);
    await abrirDetalle(page, 100);

    await expect(eventoVisible(page, 'Líder asignado')).toBeVisible();
    await expect(eventoVisible(page, 'Ingresada desde el formulario')).toBeVisible();
    for (const oculto of ['Decisión de la brigada', 'Responsable asignado', 'Comentario', 'Aviso por Slack']) {
      await expect(page.locator('.linea li', { hasText: oculto })).toHaveCount(0);
    }
  });

  test('UI-LID-05 · la brigada cambia el líder: el nuevo la ve, el anterior ya no, se descarta su decisión y se avisa por Slack', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.simplificar }]);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');   // sin concordancia: sigue en revisión
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Uno');

    await cambiarLider(page, 'Lider Tres');

    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Tres');
    await expect(dato(tarjetaLider(page), 'Líder')).not.toContainText('por jerarquía');
    await expect(eventoVisible(page, 'Decisión del líder descartada')).toBeVisible();
    await expect(page.locator('.card', { hasText: 'Decisiones' }).first().locator('dt', { hasText: 'Decisión del líder' }).locator('xpath=following-sibling::dd[1]')).toContainText('—');

    const mensajes = await slack(request);
    expect(dmPara(mensajes, CORREO.lider3)).toHaveLength(1);
    expect(dmPara(mensajes, CORREO.lider3)[0].texto).toContain('líder');

    await cambiarA(page, E.lider1);
    await abrirMisDecisiones(page);
    await expect(filas(page)).toHaveCount(0);
    await cambiarA(page, E.lider3);
    await abrirMisDecisiones(page);
    await expect(fila(page, 150)).toBeVisible();
  });

  test('UI-LID-06 · sin líder (autor sin jefe) la propuesta lo pide y, asignado uno, ese líder ya puede decidir', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autorSinJefe, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Sin líder: asígnelo para poder decidir');

    await cambiarLider(page, 'Lider Tres');
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Tres');

    await cambiarA(page, E.lider3);
    await abrirDetalle(page, 150);
    await decidirLider(page, 'Eliminar');
    await expect(dato(page.locator('.card', { hasText: 'Decisiones' }).first(), 'Decisión final')).toContainText('Eliminar');
  });

  test('UI-LID-07 · con decisión final ya no se puede cambiar el líder', async ({ page, request }) => {
    await conDecisionFinal(request);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await expect(tarjetaLider(page).getByText('Cambiar el líder')).toHaveCount(0);
    await expect(buscadorDeLider(page)).toHaveCount(0);
  });

  test('UI-LID-08 · el buscador de líder muestra nombre y cargo, y avisa de quién no tiene correo; nunca muestra correos', async ({ page, request }) => {
    await poner(request, [{ id: 150, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 150);

    await buscadorDeLider(page).fill('Lider');
    const opciones = page.getByRole('option');
    await expect(opciones.filter({ hasText: 'Lider Tres' })).toContainText('SUPERVISOR');
    await expect(opciones.filter({ hasText: 'Lider Dos' })).toContainText('sin correo');
    await expect(page.locator('body')).not.toContainText('@ejemplo.invalid');
  });

  test('UI-LID-09 · el líder guardado no cambia aunque cambie la jerarquía; las propuestas sin ficha sí siguen a la estructura', async ({ page, request }) => {
    await poner(request, [
      { id: 150, autor: E.autor1, camino: SUGIERE.eliminar },
      { id: 151, autor: E.autor1, camino: SUGIERE.eliminar }
    ]);
    await (await comoApi(request, E.brigada1)).decisionBrigada(150, 'eliminar');   // guarda a Lider Uno en la 150
    await organizacion(request, { jefes: { [E.autor1]: E.lider2 } });

    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    await expect(fila(page, 150)).toContainText('Lider Uno');
    await expect(fila(page, 150).getByText('por jerarquía')).toHaveCount(0);
    await expect(fila(page, 151)).toContainText('Lider Dos');
    await expect(fila(page, 151).getByText('por jerarquía')).toBeVisible();
  });

  test('UI-LID-10 · con la estructura de jefes caída «Mis decisiones» avisa en lugar de mostrar una lista vacía', async ({ page, request }) => {
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await organizacion(request, { falla: true });

    await entrarComo(page, E.lider1);
    await page.goto('/mis-decisiones');

    await expect(page.locator('.alert-warning')).toBeVisible();
    await expect(filas(page)).toHaveCount(0);
  });
});
