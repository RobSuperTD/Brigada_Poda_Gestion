import { expect } from '@playwright/test';
import {
  abrirDetalle, abrirGestionarDecisiones, buscadorDeLider, cambiarA, cambiarLider, comoApi, conDecisionFinal, dato, decidirLider, entrarComo, esperarTabla,
  eventoVisible, fila, filas, reiniciar, test, tarjetaLider
} from './apoyo';

/** UI-LID · el líder: lo que ve en «Gestionar decisiones», el anonimato y cómo la brigada lo cambia. */
test.describe('Líder', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  const pendientes = (page: import('@playwright/test').Page) =>
    page.locator('app-tarjeta-estadistica').filter({ hasText: 'Pendientes de mi decisión' });

  test('UI-LID-01 · «Gestionar decisiones» lista solo las propuestas del líder, incluso las derivadas sin ficha', async ({ page, m }) => {
    const [a] = m.delMismoLider(2);
    const suyas = m.deLider(a.lider!.documento);
    const otra = m.tomar(1, { excluir: suyas.map(p => p.id) })[0];
    await entrarComo(page, a.lider!.documento);

    await abrirGestionarDecisiones(page);

    await expect(filas(page)).toHaveCount(suyas.length);
    for (const p of suyas) await expect(fila(page, p.id)).toBeVisible();
    await expect(pendientes(page)).toContainText(String(suyas.length));

    await cambiarA(page, otra.lider!.documento);
    await abrirGestionarDecisiones(page);
    await expect(filas(page)).toHaveCount(m.deLider(otra.lider!.documento).length);
    await expect(fila(page, otra.id)).toBeVisible();
    await expect(fila(page, a.id)).toHaveCount(0);
  });

  test('UI-LID-02 · un colaborador que no es líder de nada ve «Gestionar decisiones» vacía', async ({ page, m }) => {
    await entrarComo(page, m.libre().documento);
    await abrirGestionarDecisiones(page);

    await expect(filas(page)).toHaveCount(0);
    await expect(page.getByText('Sin decisiones pendientes')).toBeVisible();
  });

  test('UI-LID-03 · anonimato: el líder no ve al autor ni al responsable en la lista, el detalle ni la línea de tiempo', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    const brigada = await comoApi(request, m.b2.documento);
    const responsable = m.porDocumento[0];
    await brigada.responsable(p.id, responsable.documento);   // el responsable solo se asigna de forma explícita
    await brigada.decisionBrigada(p.id, 'simplificar');

    await entrarComo(page, p.lider!.documento);
    await abrirGestionarDecisiones(page);
    await expect(page.locator('thead')).not.toContainText(/autor|responsable/i);
    await expect(page.locator('body')).not.toContainText(p.autor.nombre);
    await expect(page.locator('body')).not.toContainText(p.autor.documento);

    await abrirDetalle(page, p.id);
    await expect(page.locator('body')).not.toContainText(p.autor.nombre);
    await expect(page.locator('body')).not.toContainText(p.autor.documento);
    await expect(page.getByText('Responsable de la brigada')).toHaveCount(0);
    await expect(page.locator('.linea')).not.toContainText('Responsable asignado');
    await expect(page.locator('.linea')).not.toContainText(responsable.nombre);
  });

  test('UI-LID-09 · el líder no encuentra una propuesta buscando por el nombre del autor, y la búsqueda solo ofrece ID, actividad y proyecto', async ({ page, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await entrarComo(page, p.lider!.documento);
    await abrirGestionarDecisiones(page);
    const caja = page.getByLabel('Buscar en las decisiones');
    await expect(caja).toHaveAttribute('placeholder', 'ID, actividad o proyecto…');

    await caja.fill(p.autor.nombre);
    await esperarTabla(page);
    await expect(fila(page, p.id)).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(p.autor.nombre);

    await caja.fill(String(p.id));
    await expect(fila(page, p.id)).toBeVisible();
    await caja.fill(p.actividad.slice(0, 30));
    await expect(fila(page, p.id)).toBeVisible();
  });

  test('UI-LID-04 · el líder solo ve en su línea de tiempo los eventos que le corresponden', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    const brigada = await comoApi(request, m.b2.documento);
    await brigada.decisionBrigada(p.id, 'simplificar');
    await brigada.comentar(p.id, 'Nota interna de la brigada.');
    await entrarComo(page, p.lider!.documento);
    await abrirDetalle(page, p.id);

    await expect(eventoVisible(page, 'Líder asignado')).toBeVisible();
    await expect(eventoVisible(page, 'Ingresada desde el formulario')).toBeVisible();
    for (const oculto of ['Decisión de la brigada', 'Responsable asignado', 'Comentario', 'Aviso por Slack']) {
      await expect(page.locator('.linea li', { hasText: oculto })).toHaveCount(0);
    }
  });

  test('UI-LID-05 · la brigada cambia el líder: el nuevo la ve, el anterior ya no y se descarta la decisión del anterior', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    const nuevo = m.otroLider(p);
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'eliminar');   // sin concordancia: sigue en revisión
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    await expect(page.locator('#lider')).toHaveValue(p.lider!.nombre);

    await cambiarLider(page, nuevo.nombre);

    await expect(page.locator('#lider')).toHaveValue(nuevo.nombre);
    await expect(dato(tarjetaLider(page), 'Líder')).not.toContainText('por jerarquía');
    await expect(eventoVisible(page, 'Decisión del líder descartada')).toBeVisible();
    await expect(page.locator('.card', { hasText: 'Decisiones' }).first().locator('dt', { hasText: 'Decisión del líder' })
      .locator('xpath=following-sibling::dd[1]')).toContainText('—');

    await cambiarA(page, p.lider!.documento);
    await abrirGestionarDecisiones(page);
    await expect(fila(page, p.id)).toHaveCount(0);
    await cambiarA(page, nuevo.documento);
    await abrirGestionarDecisiones(page);
    await expect(fila(page, p.id)).toBeVisible();
  });

  test('UI-LID-06 · sin líder (autor sin jefe) la propuesta lo pide y, asignado uno, ese líder ya puede decidir', async ({ page, m }) => {
    const p = m.uno({ conLider: false });
    const nuevo = m.otroLider(p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Sin líder: asígnelo para poder decidir');

    await cambiarLider(page, nuevo.nombre);
    await expect(page.locator('#lider')).toHaveValue(nuevo.nombre);

    await cambiarA(page, nuevo.documento);
    await abrirDetalle(page, p.id);
    await decidirLider(page, 'Eliminar');
    await expect(dato(page.locator('.card', { hasText: 'Decisiones' }).first(), 'Decisión del líder')).toContainText('Eliminar');
  });

  test('UI-LID-07 · con decisión final ya no se puede cambiar el líder', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await expect(buscadorDeLider(page)).toBeDisabled();                           // el campo muestra al líder actual, sin poder cambiarlo
    await expect(tarjetaLider(page)).toContainText('No se puede cambiar: ya hay decisión final');
  });

  test('UI-LID-08 · el buscador de líder muestra nombre y cargo, y nunca correos', async ({ page, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    const buscado = m.otroLider(p);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await buscadorDeLider(page).fill(buscado.nombre);

    const opcion = page.getByRole('option').filter({ hasText: buscado.nombre }).first();
    await expect(opcion).toBeVisible();
    if (buscado.cargo) await expect(opcion).toContainText(buscado.cargo);
    await expect(page.locator('body')).not.toContainText('@');
  });
});
