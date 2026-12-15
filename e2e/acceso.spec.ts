import { expect, test } from '@playwright/test';
import { abrirDetalle, aviso, cerrarSesion, E, entrarComo, irAlMenu, menu, poner, reiniciar, SUGIERE } from './apoyo';

/** UI-ACC · acceso y permisos: quién entra a qué, vistos desde la pantalla de ingreso y el menú. */
test.describe('Acceso y permisos', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
    await poner(request, [{ id: 100, autor: E.autor1, camino: SUGIERE.eliminar }]);
  });

  test('UI-ACC-01 · la brigada entra al Backlog y ve el menú completo', async ({ page }) => {
    await entrarComo(page, E.brigada1);

    await expect(page).toHaveURL(/\/backlog/);
    expect(await menu(page)).toEqual(['Backlog', 'Calendario', 'Mis decisiones', 'Proyectos']);
  });

  test('UI-ACC-02 · un colaborador entra a «Mis decisiones» y no ve las opciones de la brigada', async ({ page }) => {
    await entrarComo(page, E.colaborador);

    await expect(page).toHaveURL(/\/mis-decisiones/);
    const opciones = await menu(page);
    expect(opciones).toContain('Mis decisiones');
    expect(opciones).not.toContain('Backlog');
    expect(opciones).not.toContain('Proyectos');
  });

  test('UI-ACC-03 · un colaborador no puede entrar al Backlog ni a Proyectos ni abrir una propuesta ajena', async ({ page }) => {
    await entrarComo(page, E.colaborador);

    await page.goto('/backlog');
    await expect(page).not.toHaveURL(/\/backlog/);
    await page.goto('/configuracion/proyectos');
    await expect(page).not.toHaveURL(/\/configuracion\/proyectos/);

    await page.goto('/propuesta/100');
    await expect(page.getByRole('heading', { name: 'Propuesta #100' })).toHaveCount(0);
    await expect(page.locator('.alert-warning')).toBeVisible();
  });

  test('UI-ACC-04 · sin sesión cualquier ruta lleva al ingreso, y al cerrar sesión se pierde el acceso', async ({ page }) => {
    await page.goto('/backlog');
    await expect(page).toHaveURL(/\/login/);

    await entrarComo(page, E.brigada1);
    await cerrarSesion(page);
    await page.goto('/backlog');
    await expect(page).toHaveURL(/\/login/);
  });

  test('UI-ACC-05 · una cédula que no existe no entra y la pantalla lo dice', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('12345678').fill('1234567');
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(aviso(page).or(page.locator('.alert-danger, .text-danger, .invalid-feedback').first())).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('UI-ACC-06 · la cédula debe tener al menos 6 dígitos y solo números', async ({ page }) => {
    await page.goto('/login');
    const entrada = page.getByPlaceholder('12345678');
    const continuar = page.getByRole('button', { name: 'Continuar' });

    await entrada.fill('123');
    await expect(continuar).toBeDisabled();
    await entrada.fill('12ab56');
    await expect(continuar).toBeDisabled();
    await entrada.fill('123456');
    await expect(continuar).toBeEnabled();
  });

  test('UI-ACC-07 · cada rol aterriza en su pantalla y el menú lleva a las demás', async ({ page }) => {
    await entrarComo(page, E.brigada1);
    await irAlMenu(page, 'Proyectos');
    await expect(page).toHaveURL(/\/configuracion\/proyectos/);
    await irAlMenu(page, 'Calendario');
    await expect(page).toHaveURL(/\/calendario/);
    await irAlMenu(page, 'Mis decisiones');
    await expect(page).toHaveURL(/\/mis-decisiones/);
    await irAlMenu(page, 'Backlog');
    await expect(page).toHaveURL(/\/backlog/);
    await abrirDetalle(page, 100);
  });
});
