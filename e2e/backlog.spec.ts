import { expect, Page } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, comoApi, dato, entrarComo, esperarTabla, estado, ETIQUETA, etiquetasDeLinea, fila, filas, reiniciar, test,
  tarjetaDecisiones, tarjetaLider, tarjetaLinea, tarjetaProyecto
} from './apoyo';

/** UI-BKL · el backlog de la brigada con las respuestas reales del formulario: qué muestra, cómo se filtra y qué no hace al consultar. */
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

  const buscar = async (page: Page, texto: string) => {
    await page.getByLabel('Buscar en el backlog').fill(texto);
    await esperarTabla(page);
  };
  const tarjetaTotal = (page: Page, titulo: string) => page.locator('app-tarjeta-estadistica').filter({ hasText: titulo });

  test('UI-BKL-01 · toda respuesta del formulario aparece como «Nueva» y las tarjetas cuentan todas', async ({ page, m }) => {
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);

    await expect(tarjetaTotal(page, 'Propuestas')).toContainText(String(m.props.length));
    await expect(tarjetaTotal(page, 'Nuevas')).toContainText(String(m.props.length));
    await expect(tarjetaTotal(page, 'En revisión')).toContainText('0');
    await expect(tarjetaTotal(page, 'Cerradas')).toContainText('0');
  });

  test('UI-BKL-02 · cada fila trae su actividad, la decisión del autor, su líder por jerarquía y sin responsable', async ({ page, m }) => {
    const [conLider] = m.tomar(1, { camino: 'simplificar' });
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);

    await buscar(page, String(conLider.id));

    const f = fila(page, conLider.id);
    await expect(f.locator('app-badge-estado').first()).toContainText('Nueva');
    await expect(f).toContainText(ETIQUETA[conLider.camino]);
    await expect(f).toContainText(conLider.lider!.nombre);
    await expect(f.getByText('por jerarquía')).toBeVisible();
    await expect(f).toContainText('Sin responsable');
  });

  test('UI-BKL-03 · una respuesta cuyo autor no tiene jefe aparece como «Sin líder»', async ({ page, m }) => {
    const [sinLider] = m.tomar(1, { conLider: false });
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);

    await buscar(page, String(sinLider.id));

    await expect(fila(page, sinLider.id)).toContainText('Sin líder');
  });

  test('UI-BKL-04 · consultar (backlog, detalle y línea de tiempo) nunca crea la ficha ni eventos', async ({ page, request, m }) => {
    const p = m.uno();
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await abrirDetalle(page, p.id);

    await expect(tarjetaLinea(page)).toContainText('Todavía no hay eventos');
    await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('—');
    expect(await estado(request)).toMatchObject({ fichas: 0, eventos: 0 });
  });

  test('UI-BKL-05 · la búsqueda filtra por actividad o por ID de Forms y se puede limpiar', async ({ page, m }) => {
    const [a, b] = m.tomar(2);
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    const filasIniciales = await filas(page).count();
    expect(filasIniciales).toBeGreaterThan(1);

    await buscar(page, a.actividad.slice(0, 40));
    await expect(fila(page, a.id)).toBeVisible();
    expect(await filas(page).count()).toBeLessThan(filasIniciales);

    await buscar(page, String(b.id));
    await expect(fila(page, b.id)).toBeVisible();

    await page.getByLabel('Limpiar la búsqueda').click();
    await esperarTabla(page);
    await expect(filas(page)).toHaveCount(filasIniciales);
  });

  test('UI-BKL-11 · la búsqueda encuentra por autor, líder, responsable y proyecto, sin distinguir mayúsculas ni tildes', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    const brigada = await comoApi(request, m.b1.documento);
    const proyecto = await brigada.crearProyecto('Taller de Conciliación', 'brigada', m.otroLider(p).documento);
    await brigada.responsable(p.id, m.b2.documento);
    await brigada.proyecto(p.id, proyecto);
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await expect(page.getByLabel('Buscar en el backlog')).toHaveAttribute('placeholder', /autor, líder, responsable o proyecto/);

    for (const texto of [p.autor.nombre.toUpperCase(), p.lider!.nombre.toLowerCase(), m.b2.nombre, 'CONCILIACION', p.actividad.slice(0, 30), String(p.id)]) {
      await buscar(page, texto);
      await expect(fila(page, p.id), `buscando «${texto}»`).toBeVisible();
    }

    await buscar(page, 'texto que no existe en ninguna propuesta');
    await expect(filas(page)).toHaveCount(0);
  });

  test('UI-BKL-06 · los filtros por columna (estado, líder) recortan la lista y se combinan', async ({ page, request, m }) => {
    const [a, b] = m.tomar(2, { camino: 'simplificar', lideresDistintos: true });
    await (await comoApi(request, m.b2.documento)).decisionBrigada(a.id, 'eliminar');   // la a: «En revisión»
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);

    await filtrar(page, 'Estado', 'En revisión');
    await expect(filas(page)).toHaveCount(1);
    await expect(fila(page, a.id)).toBeVisible();
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await esperarTabla(page);

    await filtrar(page, 'Líder', b.lider!.nombre);              // incluye al líder derivado
    await expect(filas(page)).toHaveCount(m.deLider(b.lider!.documento).length);
    await expect(fila(page, b.id)).toBeVisible();
    await filtrar(page, 'Estado', 'En revisión');              // combinados: la b no está en revisión
    await expect(filas(page)).toHaveCount(0);
    await expect(page.getByText('Backlog vacío')).toBeVisible();
  });

  test('UI-BKL-07 · las tarjetas cuentan lo mismo que la lista, también con filtros', async ({ page, request, m }) => {
    const [a, b] = m.tomar(2, { camino: 'eliminar' });
    await (await comoApi(request, a.lider!.documento)).decisionLider(a.id, 'eliminar');   // coincide con el autor: «En proceso»
    await (await comoApi(request, m.b2.documento)).decisionBrigada(b.id, 'simplificar');   // «En revisión»
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);

    const total = m.props.length;
    await expect(tarjetaTotal(page, 'Propuestas')).toContainText(String(total));
    await expect(tarjetaTotal(page, 'Nuevas')).toContainText(String(total - 2));
    await expect(tarjetaTotal(page, 'En revisión')).toContainText('1');
    await expect(tarjetaTotal(page, 'En proceso')).toContainText('1');
    await expect(tarjetaTotal(page, 'Cerradas')).toContainText('0');

    await filtrar(page, 'Estado', 'En proceso');
    await expect(tarjetaTotal(page, 'Propuestas')).toContainText('1');
  });

  test('UI-BKL-08 · agrupar por estado muestra un encabezado por grupo con su cantidad', async ({ page, request, m }) => {
    const [a] = m.tomar(1, { camino: 'simplificar' });
    await (await comoApi(request, m.b2.documento)).decisionBrigada(a.id, 'eliminar');
    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);

    await page.getByLabel('Agrupar por').selectOption({ label: 'Estado' });
    await expect(page.locator('tbody tr.table-light', { hasText: 'Nueva' })).toContainText('propuesta(s)');   // la página tiene varias nuevas

    await buscar(page, String(a.id));                                  // solo la que está en revisión
    await expect(page.locator('tbody tr.table-light', { hasText: 'En revisión' })).toContainText('1 propuesta(s)');
  });

  test('UI-BKL-09 · el detalle de una propuesta sin ficha muestra el contenido y el líder derivado; «Volver» regresa al backlog', async ({ page, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await expect(page.getByText(p.actividad.slice(0, 40)).first()).toBeVisible();
    await expect(dato(page.locator('.card').first(), 'Autor')).toContainText(p.autor.nombre);
    await expect(dato(tarjetaDecisiones(page), 'Decisión del usuario')).toContainText('Simplificar');
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText(p.lider!.nombre);
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText('por jerarquía');
    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Sin responsable');
    await expect(tarjetaProyecto(page)).toContainText('Sin proyecto');

    await page.getByRole('link', { name: 'Volver' }).click();
    await expect(page).toHaveURL(/\/backlog/);
  });

  test('UI-BKL-10 · la primera actualización crea la ficha con el líder guardado y sin responsable', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await page.locator('#dec-brigada').selectOption({ label: 'Eliminar' });
    await page.locator('.input-group', { has: page.locator('#dec-brigada') }).getByRole('button', { name: 'Registrar' }).click();

    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Sin responsable');
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText(p.lider!.nombre);
    await expect(dato(tarjetaLider(page), 'Líder')).not.toContainText('por jerarquía');
    await expect.poll(() => etiquetasDeLinea(page)).toEqual(
      expect.arrayContaining(['Ingresada desde el formulario', 'Líder asignado']));
    expect(await etiquetasDeLinea(page)).not.toContain('Responsable asignado');
    expect((await estado(request)).fichas).toBe(1);
  });
});
