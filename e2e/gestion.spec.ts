import { expect } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, aviso, cambiarA, comoApi, conDecisionFinal, confirmarResponsable, dato, elegir, elegirPersona, entrarComo, esperarTabla, etiquetasDeLinea,
  eventoVisible, fila, reiniciar, test, tarjetaLider, tarjetaLinea, tarjetaProyecto, tarjetaSeguimientos
} from './apoyo';

/** UI-RES / UI-PRY / UI-SEG / UI-EVT · lo que la brigada gestiona en el detalle de una propuesta. */
test.describe('Gestión de la propuesta', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  // ------------------------------------------------------------------------------------------------ responsable

  test('UI-RES-01 · el responsable nunca se asigna solo: decidir deja la propuesta «Sin responsable»', async ({ page, request, m }) => {
    const grupo = m.delMismoLider(3);
    const lider = grupo[0].lider!;
    const brigada = await comoApi(request, m.b1.documento);
    for (const p of grupo) await brigada.decisionBrigada(p.id, 'eliminar');

    await entrarComo(page, m.b1.documento);
    await abrirBacklog(page);
    await page.getByRole('button', { name: 'Filtrar por Líder' }).click();
    await page.getByRole('dialog', { name: 'Filtros de Líder' }).getByText(lider.nombre, { exact: true }).click();
    await page.keyboard.press('Escape');
    await esperarTabla(page);

    for (const [i, p] of grupo.entries()) {
      await expect(fila(page, p.id), `propuesta ${i + 1}`).toContainText('Sin responsable');
    }
    await abrirDetalle(page, grupo[0].id);
    await expect(page.locator('.linea li', { hasText: 'Responsable asignado' })).toHaveCount(0);
  });

  test('UI-RES-02 · cualquier miembro reasigna el responsable a otro miembro: queda en la línea de tiempo', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    const [inicial, actor, destino] = m.porDocumento;
    await (await comoApi(request, m.b1.documento)).responsable(p.id, inicial.documento);   // asignación explícita
    await entrarComo(page, actor.documento);
    await abrirDetalle(page, p.id);
    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText(inicial.nombre);

    await expect(page.locator('label[for="resp"]')).toHaveText('Reasignar el responsable');
    await elegirPersona(page, page.locator('#resp'), destino.nombre);
    await confirmarResponsable(page, 'Reasignar');

    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText(destino.nombre);
    await expect(page.locator('.linea li', { hasText: 'Responsable asignado' })).toHaveCount(2);
    await expect(page.locator('.linea li', { hasText: 'Responsable asignado' }).first()).toContainText(actor.nombre);
  });

  test('UI-RES-03 · el desplegable de responsable lista solo a los miembros de la brigada', async ({ page, m }) => {
    const p = m.uno();
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await page.locator('#resp').click();                         // las opciones ya vienen pobladas: no hace falta escribir
    const nombres = (await page.getByRole('option').locator('.fw-semibold').allTextContents()).map(o => o.trim());

    expect(nombres.sort()).toEqual(m.brigada.map(b => b.nombre).sort());
    await expect(page.locator('label[for="resp"]')).toHaveText('Asignar el responsable');   // sin responsable, el control dice «Asignar»
  });

  test('UI-RES-04 · si la primera acción es asignar el responsable, la ficha se crea con él', async ({ page, m }) => {
    const p = m.uno();
    const destino = m.porDocumento[2];
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await expect(page.locator('label[for="resp"]')).toHaveText('Asignar el responsable');
    await elegirPersona(page, page.locator('#resp'), destino.nombre);
    await confirmarResponsable(page, 'Asignar');

    await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText(destino.nombre);
    await expect(page.locator('label[for="resp"]')).toHaveText('Reasignar el responsable');   // ya hay responsable: ahora el control dice «Reasignar»
    await expect(page.locator('.linea li', { hasText: 'Responsable asignado' })).toHaveCount(1);
  });

  // ------------------------------------------------------------------------------------------------ proyecto

  test('UI-PRY-01 · asociar un proyecto de brigada deja el líder como está y el backlog muestra el proyecto', async ({ page, request, m }) => {
    const p = m.uno();
    await (await comoApi(request, m.b1.documento)).crearProyecto('Taller semanal', 'brigada', m.otroLider(p).documento);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await elegir(page.locator('#proyecto'), 'Taller semanal');
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();

    await expect(page.locator('#proyecto')).toContainText('Taller semanal');
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText(p.lider!.nombre);
    await expect(eventoVisible(page, 'Proyecto asociado')).toBeVisible();
    await abrirBacklog(page);
    await page.getByLabel('Buscar en el backlog').fill(String(p.id));
    await expect(fila(page, p.id)).toContainText('Taller semanal');
  });

  test('UI-PRY-02 · asociar un proyecto organizacional con líder cambia el líder y descarta la decisión del anterior', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'simplificar' });
    const nuevo = m.otroLider(p);
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'eliminar');
    await (await comoApi(request, m.b1.documento)).crearProyecto('Macro Ahorro', 'organizacional', nuevo.documento);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await elegir(page.locator('#proyecto'), 'Macro Ahorro');
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();

    await expect(dato(tarjetaLider(page), 'Líder')).toContainText(nuevo.nombre);
    await expect(eventoVisible(page, 'Decisión del líder descartada')).toBeVisible();

    await cambiarA(page, p.lider!.documento);
    await page.goto(`/propuesta/${p.id}`);
    await expect(page.locator('.alert-warning')).toBeVisible();
  });

  test('UI-PRY-03 · una propuesta tiene un solo proyecto: otro reemplaza al anterior y «Sin proyecto» lo quita', async ({ page, request, m }) => {
    const p = m.uno();
    const api = await comoApi(request, m.b1.documento);
    await api.crearProyecto('Proyecto uno', 'brigada', m.otroLider(p).documento);
    await api.crearProyecto('Proyecto dos', 'brigada', m.otroLider(p).documento);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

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

  test('UI-PRY-04 · con decisión final un proyecto organizacional con otro líder se rechaza con un aviso', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    await conDecisionFinal(request, p);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Macro Ahorro', 'organizacional', m.otroLider(p).documento);
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await elegir(page.locator('#proyecto'), 'Macro Ahorro');
    await tarjetaProyecto(page).getByRole('button', { name: 'Guardar' }).click();

    await expect(aviso(page)).toContainText('decisión final');
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(dato(tarjetaLider(page), 'Líder')).toContainText(p.lider!.nombre);
  });

  // ------------------------------------------------------------------------------------------------ seguimientos

  test('UI-SEG-01 · la brigada programa un seguimiento en el detalle y lo marca como realizado', async ({ page, m }) => {
    const p = m.uno();
    await entrarComo(page, m.b2.documento);
    await abrirDetalle(page, p.id);
    await expect(tarjetaSeguimientos(page)).toContainText('No hay seguimientos programados');

    await page.locator('#seg-titulo').fill('Llamar al área de producción');
    await page.locator('#seg-fecha').fill('2026-12-22T15:00');
    await page.getByRole('button', { name: 'Programar' }).click();

    await expect(tarjetaSeguimientos(page)).toContainText('Llamar al área de producción');
    await expect(tarjetaSeguimientos(page)).toContainText(m.b2.nombre);
    await expect(tarjetaSeguimientos(page).locator('app-badge-estado')).toContainText('Programado');
    await expect(eventoVisible(page, 'Seguimiento programado')).toBeVisible();

    await tarjetaSeguimientos(page).getByRole('button', { name: 'Realizado' }).click();
    await aviso(page).getByRole('button', { name: 'Marcar realizado' }).click();

    await expect(tarjetaSeguimientos(page).locator('app-badge-estado')).toContainText('Realizado');
    await expect(tarjetaSeguimientos(page).getByRole('button', { name: 'Realizado' })).toHaveCount(0);
    await expect(eventoVisible(page, 'Seguimiento realizado')).toBeVisible();
  });

  test('UI-SEG-02 · un seguimiento puede cancelarse y el responsable puede ser otro miembro de la brigada', async ({ page, m }) => {
    const p = m.uno();
    const otro = m.porDocumento[2];
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    await page.locator('#seg-titulo').fill('Revisar el avance');
    await page.locator('#seg-fecha').fill('2026-12-23T10:00');
    await elegirPersona(page, page.locator('#seg-resp'), otro.nombre);
    await page.getByRole('button', { name: 'Programar' }).click();
    await expect(tarjetaSeguimientos(page)).toContainText(otro.nombre);

    await tarjetaSeguimientos(page).getByRole('button', { name: 'Cancelar' }).click();
    await aviso(page).getByRole('button', { name: 'Cancelar seguimiento' }).click();

    await expect(tarjetaSeguimientos(page).locator('app-badge-estado')).toContainText('Cancelado');
    await expect(eventoVisible(page, 'Seguimiento cancelado')).toBeVisible();
  });

  test('UI-SEG-03 · el líder no ve el formulario de seguimientos ni los eventos de seguimiento', async ({ page, request, m }) => {
    const p = m.uno();
    await (await comoApi(request, m.b1.documento)).seguimiento({ idPropuesta: p.id, titulo: 'Interno', fechaProgramada: '2026-12-22T15:00:00Z' });
    await entrarComo(page, p.lider!.documento);
    await abrirDetalle(page, p.id);

    await expect(page.locator('#seg-titulo')).toHaveCount(0);
    await expect(page.locator('.linea li', { hasText: 'Seguimiento' })).toHaveCount(0);
  });

  // ------------------------------------------------------------------------------------------------ línea de tiempo

  test('UI-EVT-01 · los comentarios internos quedan en la línea de tiempo de la brigada y el líder no los ve', async ({ page, m }) => {
    const p = m.uno();
    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);
    const comentar = page.getByRole('button', { name: 'Comentar' });
    await expect(comentar).toBeDisabled();

    await page.getByLabel('Comentario interno').fill('Revisar con calidad antes de decidir.');
    await comentar.click();

    await expect(eventoVisible(page, 'Revisar con calidad antes de decidir.')).toBeVisible();
    await expect(page.getByLabel('Comentario interno')).toHaveValue('');

    await cambiarA(page, p.lider!.documento);
    await abrirDetalle(page, p.id);
    await expect(page.locator('.linea')).not.toContainText('Revisar con calidad');
    await expect(page.getByLabel('Comentario interno')).toHaveCount(0);
  });

  test('UI-EVT-02 · la línea de tiempo cuenta toda la vida de la propuesta, en orden, con quién hizo cada cosa', async ({ page, request, m }) => {
    const p = m.uno({ camino: 'eliminar' });
    const brigada = await comoApi(request, m.b1.documento);
    await brigada.responsable(p.id, m.b1.documento);   // el responsable solo se asigna de forma explícita
    await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, 'simplificar');
    await brigada.decisionBrigada(p.id, 'eliminar');
    await (await comoApi(request, m.b2.documento)).decisionBrigada(p.id, 'simplificar');
    await brigada.impacto(p.id, 3, 12);
    await brigada.cerrar(p.id);

    await entrarComo(page, m.b1.documento);
    await abrirDetalle(page, p.id);

    const etiquetas = (await etiquetasDeLinea(page)).filter(e => e !== 'Aviso por Slack').reverse();   // lo más reciente va arriba
    expect(etiquetas).toEqual([
      'Ingresada desde el formulario', 'Líder asignado', 'Responsable asignado', 'Decisión del líder',
      'Decisión de la brigada', 'Decisión de la brigada', 'Decisión final', 'Impacto registrado', 'Cerrada'
    ]);
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Decisión del líder' })).toContainText(p.lider!.nombre);
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Ingresada desde el formulario' })).toContainText('Sistema');
    await expect(tarjetaLinea(page).locator('.linea li', { hasText: 'Cerrada' })).toContainText(m.b1.nombre);
  });
});
