import { expect } from '@playwright/test';
import {
  abrirBacklog, abrirDetalle, abrirGestionarDecisiones, aviso, cambiarA, cerrarPropuesta, confirmarResponsable, elegirPersona, dato, decidirBrigada, decidirLider, elegir,
  entrarComo, estado, etiquetasDeLinea, fila, irAlMenu, llenarImpacto, pasarASeguimiento, reiniciar, test, tarjetaDecisiones, tarjetaLider, tarjetaProyecto,
  tarjetaSeguimientos, confirmarModal, elegirProyecto
} from './apoyo';

/** UI-REC · la vida completa de una propuesta, contada como la viven las personas: de la respuesta del formulario al cierre. */
test('UI-REC-01 · una propuesta recorre toda la aplicación: formulario → brigada → líder → proyecto → seguimiento → cierre', async ({ page, request, m }) => {
  test.setTimeout(150_000);
  await reiniciar(request);
  const [p, otra] = m.delMismoLider(2, { camino: 'simplificar' });
  const lider = p.lider!;
  const [responsable, brigada2] = m.porDocumento;   // quien se asignará como responsable (explícitamente) y quien decide primero
  const proyectoLider = m.otroLider(p);

  // 1. Nadie ha abierto la aplicación: las respuestas del formulario no han creado fichas ni eventos.
  // 2. La brigada ve las propuestas como «Nueva», con su líder por jerarquía.
  await entrarComo(page, brigada2.documento);
  await abrirBacklog(page);
  await page.getByLabel('Buscar en el backlog').fill(String(p.id));
  await expect(fila(page, p.id).locator('app-badge-estado').first()).toContainText('Nueva');
  await expect(fila(page, p.id)).toContainText(lider.nombre);
  expect(await estado(request)).toMatchObject({ fichas: 0, eventos: 0 });

  // 3. La brigada decide sobre la propuesta: pasa a «En revisión» y se crea la ficha, todavía sin responsable (nunca se asigna solo);
  //    después la brigada asigna el responsable de forma explícita.
  await abrirDetalle(page, p.id);
  await decidirBrigada(page, 'Simplificar');
  await expect(page.locator('app-badge-estado').first()).toContainText('En revisión');
  await expect(dato(tarjetaLider(page), 'Responsable de la brigada')).toContainText('Sin responsable');
  expect((await estado(request)).fichas).toBe(1);
  await elegirPersona(page, page.locator('#resp'), responsable.nombre);
  await confirmarResponsable(page, 'Asignar');
  await expect(page.locator('#resp')).toHaveValue(responsable.nombre);

  // 4. El líder la encuentra en «Gestionar decisiones» sin ver al autor ni lo que decidió la brigada, y decide lo mismo que la brigada.
  await cambiarA(page, lider.documento);
  await abrirGestionarDecisiones(page);
  await expect(fila(page, p.id)).toContainText(p.actividad.slice(0, 40));
  await expect(page.locator('body')).not.toContainText(p.autor.nombre);
  await abrirDetalle(page, p.id);
  await expect(page.getByText('Decisión de la brigada')).toHaveCount(0);
  await decidirLider(page, 'Simplificar');
  await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Simplificar');
  await expect(page.locator('app-badge-estado').first()).toContainText('En proceso');

  // 5. El responsable crea un proyecto y asocia la propuesta; programa un seguimiento y lo da por realizado.
  await cambiarA(page, responsable.documento);
  await irAlMenu(page, 'Proyectos');
  await page.getByRole('button', { name: 'Nuevo proyecto' }).click();
  await page.locator('#py-nombre').fill('Automatizar conciliaciones');
  await page.locator('#py-tipo').selectOption({ label: 'Brigada' });
  await page.locator('.modal.d-block').getByLabel('Buscar un líder por nombre, cargo o cédula…').fill(proyectoLider.nombre);
  await page.getByRole('option').filter({ hasText: proyectoLider.nombre }).first().click();
  await page.locator('.modal.d-block').getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Automatizar conciliaciones' })).toBeVisible();

  await abrirDetalle(page, p.id);
  await elegirProyecto(page, 'Automatizar conciliaciones');
  await expect(page.locator('.linea li', { hasText: 'Proyecto asociado' })).toHaveCount(1);
  await expect(page.locator('#lider')).toHaveValue(lider.nombre);   // proyecto de brigada: el líder no cambia

  await page.locator('#seg-titulo').fill('Revisar el avance con el equipo');
  await page.locator('#seg-fecha').fill('2026-12-30T09:00');
  await page.getByRole('button', { name: 'Programar' }).click();
  await expect(tarjetaSeguimientos(page)).toContainText('Revisar el avance con el equipo');
  await tarjetaSeguimientos(page).getByRole('button', { name: 'Realizado' }).click();
  await confirmarModal(page, 'Marcar realizado');
  await expect(tarjetaSeguimientos(page).locator('app-badge-estado')).toContainText('Realizado');

  // 6. Pasa la propuesta a seguimiento, registra el impacto y cierra (todo en un solo paso).
  await pasarASeguimiento(page);
  await expect(page.locator('app-badge-estado').first()).toContainText('En seguimiento');
  await llenarImpacto(page, '3', '12');
  await cerrarPropuesta(page);
  await expect(page.locator('app-badge-estado').first()).toContainText('Cerrada');

  // 7. La línea de tiempo cuenta la historia completa, en orden (lo más reciente va arriba).
  const etiquetas = (await etiquetasDeLinea(page)).filter(e => e !== 'Aviso por Slack').reverse();
  expect(etiquetas).toEqual([
    'Ingresada desde el formulario', 'Líder asignado', 'Decisión de la brigada', 'Responsable asignado', 'Decisión del líder', 'Decisión final',
    'Proyecto asociado', 'Seguimiento programado', 'Seguimiento realizado', 'Pasada a seguimiento', 'Seguimiento programado',
    'Impacto registrado', 'Cerrada'
  ]);

  // 8. El backlog y las tarjetas reflejan el estado: una cerrada y otra todavía nueva.
  await abrirBacklog(page);
  await page.getByLabel('Buscar en el backlog').fill(String(p.id));
  await expect(fila(page, p.id).locator('app-badge-estado').first()).toContainText('Cerrada');
  await expect(fila(page, p.id)).toContainText('Automatizar conciliaciones');
  await page.getByLabel('Buscar en el backlog').fill(String(otra.id));
  await expect(fila(page, otra.id).locator('app-badge-estado').first()).toContainText('Nueva');
  await page.getByLabel('Limpiar la búsqueda').click();
  await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Cerradas' })).toContainText('1');
  await expect(page.locator('app-tarjeta-estadistica').filter({ hasText: 'Nuevas' })).toContainText(String(m.props.length - 1));

  // 9. El líder ve su propuesta cerrada.
  await cambiarA(page, lider.documento);
  await abrirGestionarDecisiones(page);
  await expect(fila(page, p.id).locator('app-badge-estado').first()).toContainText('Cerrada');
});

test('UI-REC-02 · el camino de «aclarar procedimiento» es neutral: no queda pendiente y cualquiera de la brigada puede cambiarlo', async ({ page, request, m }) => {
  test.setTimeout(90_000);
  await reiniciar(request);
  const p = m.uno({ camino: 'eliminar' });

  await entrarComo(page, m.b1.documento);
  await abrirDetalle(page, p.id);
  await decidirBrigada(page, 'Aclarar procedimiento');
  await expect(page.getByText('Pendiente de confirmación')).toHaveCount(0);
  await expect(page.locator('app-badge-estado').first()).not.toContainText('En proceso');
  await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Aclarar procedimiento');

  // Quien la puso puede cambiarla.
  await decidirBrigada(page, 'Mantener');
  await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Mantener');

  // Y otro miembro de la brigada también.
  await cambiarA(page, m.b3.documento);
  await abrirDetalle(page, p.id);
  await decidirBrigada(page, 'Eliminar');
  await expect(dato(tarjetaDecisiones(page), 'Decisión de la brigada')).toContainText('Eliminar');

  // Con el líder de acuerdo, la propuesta pasa a seguimiento con la decisión final.
  await cambiarA(page, p.lider!.documento);
  await abrirDetalle(page, p.id);
  await decidirLider(page, 'Eliminar');

  await expect(page.locator('app-badge-estado').first()).toContainText('En seguimiento');
  await expect(dato(tarjetaDecisiones(page), 'Decisión final')).toContainText('Eliminar');
});
