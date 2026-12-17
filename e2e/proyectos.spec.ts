import { expect, Page } from '@playwright/test';
import { aviso, comoApi, entrarComo, irAlMenu, reiniciar, test
} from './apoyo';

/** UI-CFG · Configuración → Proyectos: tipos de proyecto y proyectos (R-PRY, §2.6). */
test.describe('Configuración de proyectos', () => {
  test.beforeEach(async ({ page, request, m }) => {
    await reiniciar(request);
    await entrarComo(page, m.b1.documento);
    await irAlMenu(page, 'Proyectos');
    await expect(page.locator('.tipo-item').first()).toBeVisible();
  });

  const tipo = (page: Page, nombre: string) => page.locator('.tipo-item', { hasText: nombre });
  const modal = (page: Page) => page.locator('.modal.d-block');
  const filaProyecto = (page: Page, nombre: string) => page.locator('tbody tr', { hasText: nombre });

  async function crearProyecto(page: Page, nombre: string, tipoNombre: string, lider: string) {
    await page.getByRole('button', { name: 'Nuevo proyecto' }).click();
    await page.locator('#py-nombre').fill(nombre);
    await page.locator('#py-tipo').selectOption({ label: tipoNombre });
    await modal(page).getByLabel('Buscar un líder por nombre, cargo o cédula…').fill(lider);
    await page.getByRole('option').filter({ hasText: lider }).first().click();
    await modal(page).getByRole('button', { name: 'Crear proyecto' }).click();
  }

  test('UI-CFG-01 · están los dos tipos base y al elegir uno se ven sus proyectos', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Taller semanal', 'brigada', l1.documento);
    await page.reload();
    await expect(tipo(page, 'Brigada')).toBeVisible();
    await expect(tipo(page, 'Organizacional')).toBeVisible();

    await tipo(page, 'Brigada').click();

    await expect(page.getByText('Proyectos de «Brigada»')).toBeVisible();
    await expect(filaProyecto(page, 'Taller semanal')).toContainText(l1.nombre);
    await tipo(page, 'Organizacional').click();
    await expect(page.getByText('Proyectos de «Organizacional»')).toBeVisible();
    await expect(filaProyecto(page, 'Taller semanal')).toHaveCount(0);
  });

  test('UI-CFG-02 · se crea un proyecto en un modal, con su tipo y su líder, y aparece en la lista del tipo', async ({ page, m }) => {
    const [l1, l2] = m.lideres(2);
    await tipo(page, 'Organizacional').click();

    await crearProyecto(page, 'Macro Ahorro', 'Organizacional', l1.nombre);

    await expect(modal(page)).toHaveCount(0);
    await expect(filaProyecto(page, 'Macro Ahorro')).toContainText(l1.nombre);
    await expect(filaProyecto(page, 'Macro Ahorro')).toContainText('0');   // propuestas asociadas
  });

  test('UI-CFG-03 · el nombre del proyecto es único entre los activos: repetirlo muestra un aviso', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Macro Ahorro', 'organizacional', l1.documento);
    await page.reload();
    await tipo(page, 'Organizacional').click();

    await crearProyecto(page, 'macro AHORRO', 'Organizacional', l2.nombre);

    await expect(aviso(page)).toContainText('Ya existe un proyecto activo con ese nombre');
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await expect(filaProyecto(page, 'Macro Ahorro')).toHaveCount(1);
  });

  test('UI-CFG-04 · faltan datos: el modal pide nombre, tipo y líder antes de guardar', async ({ page, m }) => {
    const [l1, l2] = m.lideres(2);
    await tipo(page, 'Brigada').click();
    await page.getByRole('button', { name: 'Nuevo proyecto' }).click();
    await page.locator('#py-nombre').fill('Sin líder');

    await modal(page).getByRole('button', { name: 'Crear proyecto' }).click();

    await expect(aviso(page)).toContainText('obligatorios');
  });

  test('UI-CFG-05 · se edita un proyecto desde su botón (el modal trae los datos actuales)', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Taller semanal', 'brigada', l1.documento);
    await page.reload();
    await tipo(page, 'Brigada').click();

    await page.getByRole('button', { name: 'Editar Taller semanal' }).click();
    await expect(page.locator('#py-nombre')).toHaveValue('Taller semanal');
    await expect(modal(page)).toContainText(l1.nombre);
    await page.locator('#py-nombre').fill('Taller quincenal');
    await modal(page).getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(filaProyecto(page, 'Taller quincenal')).toBeVisible();
    await expect(filaProyecto(page, 'Taller semanal')).toHaveCount(0);
  });

  test('UI-CFG-06 · inactivar un proyecto lo oculta; «Ver inactivos» lo muestra marcado y sin acciones', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Taller semanal', 'brigada', l1.documento);
    await page.reload();
    await tipo(page, 'Brigada').click();

    await page.getByRole('button', { name: 'Inactivar Taller semanal' }).click();
    await aviso(page).getByRole('button', { name: 'Inactivar' }).click();

    await expect(filaProyecto(page, 'Taller semanal')).toHaveCount(0);
    await page.getByLabel('Ver inactivos').check();
    await expect(filaProyecto(page, 'Taller semanal')).toContainText('inactivo');
    await expect(page.getByRole('button', { name: 'Editar Taller semanal' })).toHaveCount(0);
  });

  test('UI-CFG-07 · con «Nuevo tipo de proyecto» se crea un tipo, queda elegido y los tipos base no se pueden inactivar', async ({ page, m }) => {
    const [l1, l2] = m.lideres(2);
    await page.getByRole('button', { name: 'Nuevo tipo de proyecto' }).click();
    await page.locator('#tipo-nombre').fill('Mejora continua');
    await modal(page).getByRole('button', { name: 'Crear tipo' }).click();

    await expect(tipo(page, 'Mejora continua')).toHaveClass(/activo/);
    await expect(page.getByText('Proyectos de «Mejora continua»')).toBeVisible();

    await expect(tipo(page, 'Brigada').getByRole('button', { name: 'Inactivar Brigada' })).toHaveCount(0);
    await expect(tipo(page, 'Organizacional').getByRole('button', { name: 'Inactivar Organizacional' })).toHaveCount(0);
    await tipo(page, 'Mejora continua').hover();
    await expect(tipo(page, 'Mejora continua').getByRole('button', { name: 'Inactivar Mejora continua' })).toBeVisible();
  });

  test('UI-CFG-08 · un tipo repetido se rechaza y un tipo se puede renombrar', async ({ page, m }) => {
    const [l1, l2] = m.lideres(2);
    await page.getByRole('button', { name: 'Nuevo tipo de proyecto' }).click();
    await page.locator('#tipo-nombre').fill('Calidad');
    await modal(page).getByRole('button', { name: 'Crear tipo' }).click();
    await expect(tipo(page, 'Calidad')).toBeVisible();

    await page.getByRole('button', { name: 'Nuevo tipo de proyecto' }).click();
    await page.locator('#tipo-nombre').fill('calidad');
    await modal(page).getByRole('button', { name: 'Crear tipo' }).click();
    await expect(aviso(page)).toContainText('Ya existe un tipo de proyecto');
    await aviso(page).getByRole('button', { name: /ok|aceptar/i }).click();
    await modal(page).getByRole('button', { name: 'Cancelar' }).click();

    await tipo(page, 'Calidad').hover();
    await page.getByRole('button', { name: 'Renombrar Calidad' }).click();
    await page.locator('#tipo-nombre').fill('Calidad total');
    await modal(page).getByRole('button', { name: 'Guardar' }).click();
    await expect(tipo(page, 'Calidad total')).toBeVisible();
  });

  test('UI-CFG-09 · un tipo con proyectos activos no se puede inactivar y el aviso ofrece moverlos', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    await page.getByRole('button', { name: 'Nuevo tipo de proyecto' }).click();
    await page.locator('#tipo-nombre').fill('Calidad');
    await modal(page).getByRole('button', { name: 'Crear tipo' }).click();
    await crearProyecto(page, 'Proyecto de calidad', 'Calidad', l2.nombre);
    await expect(filaProyecto(page, 'Proyecto de calidad')).toBeVisible();

    await tipo(page, 'Calidad').hover();
    await page.getByRole('button', { name: 'Inactivar Calidad' }).click();
    await aviso(page).getByRole('button', { name: 'Inactivar' }).click();

    await expect(page.locator('.alert-warning')).toContainText('proyectos activos');
    await expect(page.getByRole('button', { name: /Mover proyectos/ })).toBeVisible();
  });

  test('UI-CFG-10 · un proyecto se mueve a otro tipo (R-PRY-06): el modal explica las reglas y no pide líder', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    await (await comoApi(request, m.b1.documento)).crearProyecto('Taller semanal', 'brigada', l1.documento);
    await page.reload();
    await tipo(page, 'Brigada').click();

    await page.getByRole('button', { name: 'Mover Taller semanal a otro tipo' }).click();

    await expect(modal(page)).toContainText('Las propuestas ya asociadas conservan su líder');
    await expect(modal(page)).toContainText('«Organizacional» con líder fija el líder de la propuesta; otro tipo no lo cambia');
    await expect(modal(page)).not.toContainText('Líder responsable');
    await expect(modal(page)).toContainText('Taller semanal');

    await page.locator('#tipo-destino').selectOption({ label: 'Organizacional' });
    await modal(page).getByRole('button', { name: /Mover 1 proyecto/ }).click();

    await expect(modal(page)).toContainText('proyecto(s) movidos');
    await modal(page).getByRole('button', { name: 'Cerrar' }).click();

    // El proyecto sale de «Brigada» y aparece en «Organizacional».
    await expect(filaProyecto(page, 'Taller semanal')).toHaveCount(0);
    await tipo(page, 'Organizacional').click();
    await expect(filaProyecto(page, 'Taller semanal')).toBeVisible();
  });

  test('UI-CFG-11 · varios proyectos se mueven en bloque con «Mover seleccionados»', async ({ page, request, m }) => {
    const [l1, l2] = m.lideres(2);
    const brigada = await comoApi(request, m.b1.documento);
    await brigada.crearProyecto('Taller semanal', 'brigada', l1.documento);
    await brigada.crearProyecto('Cosecha mensual', 'brigada', l2.documento);
    await page.reload();
    await tipo(page, 'Brigada').click();

    await expect(page.getByRole('button', { name: /Mover seleccionados/ })).toBeDisabled();
    await page.getByLabel('Seleccionar todos').check();
    await expect(page.getByRole('button', { name: /Mover seleccionados/ })).toBeEnabled();

    await page.getByRole('button', { name: /Mover seleccionados/ }).click();
    await expect(modal(page)).toContainText('Taller semanal');
    await expect(modal(page)).toContainText('Cosecha mensual');

    await page.locator('#tipo-destino').selectOption({ label: 'Organizacional' });
    await modal(page).getByRole('button', { name: /Mover 2 proyecto/ }).click();

    await expect(modal(page)).toContainText('2');
    await modal(page).getByRole('button', { name: 'Cerrar' }).click();

    await expect(filaProyecto(page, 'Taller semanal')).toHaveCount(0);
    await tipo(page, 'Organizacional').click();
    await expect(filaProyecto(page, 'Taller semanal')).toBeVisible();
    await expect(filaProyecto(page, 'Cosecha mensual')).toBeVisible();
  });
});
