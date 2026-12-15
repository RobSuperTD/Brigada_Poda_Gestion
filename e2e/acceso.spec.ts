import { expect } from '@playwright/test';
import { abrirDetalle, aviso, cerrarSesion, entrarComo, irAlMenu, menu, reiniciar, test } from './apoyo';

/** UI-ACC · acceso y permisos: quién entra a qué, vistos desde la pantalla de ingreso y el menú. */
test.describe('Acceso y permisos', () => {
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  test('UI-ACC-01 · la brigada entra al Backlog y ve el menú completo', async ({ page, m }) => {
    await entrarComo(page, m.b1.documento);

    await expect(page).toHaveURL(/\/backlog/);
    expect(await menu(page)).toEqual(['Backlog', 'Calendario', 'Gestionar decisiones', 'Proyectos']);
  });

  test('UI-ACC-02 · un colaborador entra a «Gestionar decisiones» y no ve las opciones de la brigada', async ({ page, m }) => {
    await entrarComo(page, m.libre().documento);

    await expect(page).toHaveURL(/\/gestionar-decisiones/);
    const opciones = await menu(page);
    expect(opciones).toContain('Gestionar decisiones');
    expect(opciones).not.toContain('Backlog');
    expect(opciones).not.toContain('Proyectos');
  });

  test('UI-ACC-03 · un colaborador no puede entrar al Backlog ni a Proyectos ni abrir una propuesta ajena', async ({ page, m }) => {
    const propuesta = m.uno();
    await entrarComo(page, m.libre().documento);

    await page.goto('/backlog');
    await expect(page).not.toHaveURL(/\/backlog/);
    await page.goto('/configuracion/proyectos');
    await expect(page).not.toHaveURL(/\/configuracion\/proyectos/);

    await page.goto(`/propuesta/${propuesta.id}`);
    await expect(page.getByRole('heading', { name: `Propuesta #${propuesta.id}` })).toHaveCount(0);
    await expect(page.locator('.alert-warning')).toBeVisible();
  });

  test('UI-ACC-04 · sin sesión cualquier ruta lleva al ingreso, y al cerrar sesión se pierde el acceso', async ({ page, m }) => {
    await page.goto('/backlog');
    await expect(page).toHaveURL(/\/login/);

    await entrarComo(page, m.b1.documento);
    await cerrarSesion(page);
    await page.goto('/backlog');
    await expect(page).toHaveURL(/\/login/);
  });

  test('UI-ACC-05 · una cédula que no existe no entra y la pantalla lo dice', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('12345678').fill('0000012')   // con ceros a la izquierda: ninguna cédula real lo es;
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

  test('UI-ACC-07 · cada rol aterriza en su pantalla y el menú lleva a las demás', async ({ page, m }) => {
    const propuesta = m.uno();
    await entrarComo(page, m.b1.documento);
    await irAlMenu(page, 'Proyectos');
    await expect(page).toHaveURL(/\/configuracion\/proyectos/);
    await irAlMenu(page, 'Calendario');
    await expect(page).toHaveURL(/\/calendario/);
    await irAlMenu(page, 'Gestionar decisiones');
    await expect(page).toHaveURL(/\/gestionar-decisiones/);
    await irAlMenu(page, 'Backlog');
    await expect(page).toHaveURL(/\/backlog/);
    await abrirDetalle(page, propuesta.id);
  });
});
