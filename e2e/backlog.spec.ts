import { expect, Page, test } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, comoApi, dato, E, entrarComo, esperarTabla, estado, etiquetasDeLinea, fila, filas, organizacion, poner, reiniciar,
  SUGIERE, tarjetaDecisiones, tarjetaLider, tarjetaLinea, tarjetaProyecto
} from './apoyo';

/** UI-BKL · el backlog de la brigada: qué muestra, cómo se filtra y qué no hace al consultar. */
test.describe('Backlog', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  /** Abre el panel de filtro de una columna, marca una opción y lo cierra. */
  async function filtrar(page: Page, columna: string, opcion: string) {
    await page.getByRole('button', { name: `Filtrar por ${columna}` }).click();
    const panel = page.getByRole('dialog', { name: `Filtros de ${columna}` });
    await panel.getByText(opcion, { exact: true }).click();
    await page.keyboard.press('Escape');
    await esperarTabla(page);
  }

  test('UI-BKL-01 · toda respuesta del formulario aparece como «Nueva», con su líder por jerarquía y sin responsable', async ({ page, request }) => {
    await poner(request, [
      { id: 100, autor: E.autor1, camino: SUGIERE.eliminar, actividad: 'Pegar datos a mano' },
      { id: 101, autor: E.autor3, camino: SUGIERE.simplificar, actividad: 'Conciliar inventario' },
      { id: 102, autor: E.autorSinJefe, camino: SUGIERE.automatizar, actividad: 'Reportar turnos' }
    ]);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Propuestas' })).toContainText('3');
    await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Nuevas' })).toContainText('3');

    const uno = fila(page, 100);
    await expect(uno).toContainText('Pegar datos a mano');
    await expect(uno.locator('app-badge-estado')).toContainText('Nueva');
    await expect(uno).toContainText('Eliminar');                       // decisión del usuario
    await expect(uno).toContainText('Lider Uno');
    await expect(uno.getByText('por jerarquía')).toBeVisible();
    await expect(uno).toContainText('Sin responsable');

    await expect(fila(page, 101)).toContainText('Lider Dos');
    await expect(fila(page, 101).getByText('por jerarquía')).toBeVisible();
    await expect(fila(page, 102)).toContainText('Sin líder');
  });

  test('UI-BKL-02 · consultar (backlog, detalle y línea de tiempo) nunca crea la ficha ni eventos', async ({ page, request }) => {
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);
    await abrirDetalle(page, 100);

    await expect(tarjetaLinea(page)).toContainText('Todavía no hay eventos');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('—');
    expect(await estado(request)).toMatchObject({ fichas: 0, eventos: 0 });
  });

  test('UI-BKL-03 · la búsqueda filtra por actividad o por ID de Forms y se puede limpiar', async ({ page, request }) => {
    await poner(request, [
      { id: 200, autor: E.autor1, actividad: 'Tarea rutinaria' },
      { id: 201, autor: E.autor1, actividad: 'Conciliar inventario' },
      { id: 202, autor: E.autor2, actividad: 'Reportar turnos' }
    ]);
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    const caja = page.getByLabel('Buscar en el backlog');
    await caja.fill('inventario');
    await expect(filas(page)).toHaveCount(1);
    await expect(fila(page, 201)).toBeVisible();

    await caja.fill('202');
    await expect(filas(page)).toHaveCount(1);
    await expect(fila(page, 202)).toBeVisible();

    await page.getByLabel('Limpiar la búsqueda').click();
    await expect(filas(page)).toHaveCount(3);
  });

  test('UI-BKL-04 · los filtros por columna (estado, decisión, líder) recortan la lista y se combinan', async ({ page, request }) => {
    await poner(request, [
      { id: 150, autor: E.autor1, camino: SUGIERE.eliminar },
      { id: 151, autor: E.autor1, camino: SUGIERE.simplificar },
      { id: 152, autor: E.autor3, camino: SUGIERE.eliminar }
    ]);
    const lider = await comoApi(request, E.lider1);
    const brigada = await comoApi(request, E.brigada2);
    await lider.decisionLider(150, 'eliminar');         // la 150: final «eliminar» → En proceso
    await brigada.decisionBrigada(151, 'eliminar');     // la 151: En revisión
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    await filtrar(page, 'Estado', 'Nueva');
    await expect(filas(page)).toHaveCount(1);
    await expect(fila(page, 152)).toBeVisible();
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await esperarTabla(page);

    await filtrar(page, 'Decisión final', 'Eliminar');
    await expect(filas(page)).toHaveCount(1);
    await expect(fila(page, 150)).toBeVisible();
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await esperarTabla(page);

    await filtrar(page, 'Líder', 'Lider Dos');                 // incluye al líder derivado
    await expect(filas(page)).toHaveCount(1);
    await expect(fila(page, 152)).toBeVisible();
    await filtrar(page, 'Estado', 'En revisión');              // combinados no dejan nada
    await expect(filas(page)).toHaveCount(0);
    await expect(page.getByText('Backlog vacío')).toBeVisible();
  });

  test('UI-BKL-05 · las tarjetas cuentan lo mismo que la lista, también con filtros', async ({ page, request }) => {
    await poner(request, [
      { id: 150, autor: E.autor1, camino: SUGIERE.eliminar },
      { id: 151, autor: E.autor1, camino: SUGIERE.simplificar },
      { id: 152, autor: E.autor3, camino: SUGIERE.eliminar }
    ]);
    await (await comoApi(request, E.lider1)).decisionLider(150, 'eliminar');
    await (await comoApi(request, E.brigada2)).decisionBrigada(151, 'eliminar');
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    const tarjeta = (titulo: string) => page.locator('app-tarjeta-estadistica').filter({ hasText: titulo });
    await expect(tarjeta('Propuestas')).toContainText('3');
    await expect(tarjeta('Nuevas')).toContainText('1');
    await expect(tarjeta('En revisión')).toContainText('1');
    await expect(tarjeta('En proceso')).toContainText('1');
    await expect(tarjeta('Cerradas')).toContainText('0');

    await filtrar(page, 'Estado', 'En proceso');
    await expect(tarjeta('Propuestas')).toContainText('1');
  });

  test('UI-BKL-06 · agrupar por estado muestra un encabezado por grupo con su cantidad', async ({ page, request }) => {
    await poner(request, [
      { id: 150, autor: E.autor1, camino: SUGIERE.eliminar },
      { id: 151, autor: E.autor1, camino: SUGIERE.simplificar },
      { id: 152, autor: E.autor3, camino: SUGIERE.eliminar }
    ]);
    await (await comoApi(request, E.brigada2)).decisionBrigada(151, 'eliminar');
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    await page.getByLabel('Agrupar por').selectOption({ label: 'Estado' });

    await expect(page.locator('tbody tr.table-light', { hasText: 'Nueva' })).toContainText('2 propuesta(s)');
    await expect(page.locator('tbody tr.table-light', { hasText: 'En revisión' })).toContainText('1 propuesta(s)');
  });

  test('UI-BKL-07 · con la estructura de jefes caída el backlog sigue y el líder se marca «Estructura no disponible»', async ({ page, request }) => {
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await organizacion(request, { falla: true });
    await entrarComo(page, E.brigada1);
    await abrirBacklog(page);

    await expect(fila(page, 100)).toContainText('Estructura no disponible');
  });

  test('UI-BKL-08 · el detalle de una propuesta sin ficha muestra el contenido y el líder derivado; «Volver» regresa al backlog', async ({ page, request }) => {
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.simplificar, actividad: 'Pegar datos a mano' }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 100);

    await expect(page.getByText('Pegar datos a mano').first()).toBeVisible();
    await expect(dato(page.locator('.card').first(), 'Autor')).toContainText('Autora Reservada Uno');
    await expect(dato(tarjetaDecisiones(page), 'Decisión del usuario')).toContainText('Simplificar');
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Uno');
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('por jerarquía');
    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Sin responsable');
    await expect(tarjetaProyecto(page)).toContainText('Sin proyecto');

    await page.getByRole('link', { name: 'Volver' }).click();
    await expect(page).toHaveURL(/\/backlog/);
  });

  test('UI-BKL-09 · la primera actualización crea la ficha: responsable, líder guardado y los tres primeros eventos', async ({ page, request }) => {
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.eliminar }]);
    await entrarComo(page, E.brigada1);
    await abrirDetalle(page, 100);

    await page.locator('#dec-brigada').selectOption({ label: 'Eliminar' });
    await page.locator('.input-group', { has: page.locator('#dec-brigada') }).getByRole('button', { name: 'Registrar' }).click();

    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Brigada Uno');
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('Lider Uno');
    await expect(dato(tarjetaLider(page), 'Líder')).not.toContainText('por jerarquía');
    await expect.poll(() => etiquetasDeLinea(page)).toEqual(
      expect.arrayContaining(['Ingresada desde el formulario', 'Responsable asignado', 'Líder asignado']));
    expect((await estado(request)).fichas).toBe(1);
  });
});
