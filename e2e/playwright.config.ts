import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Pruebas e2e de interfaz: un navegador real recorre la aplicación completa con la configuración de desarrollo (frontend compilado + API
 * real + Snowflake, personas, jerarquía, miembros y Slack reales). Lo único simulado es el ingreso, por cédula; la base de gestión es una
 * temporal que el servidor `MS_Brigada_Poda_Gestion.E2EHost` crea y borra. Ver `docs/pruebas_e2e_interfaz.md`.
 *
 *   npm run e2e:preparar   # compila el frontend (configuración «e2e») y el servidor de pruebas
 *   npm run e2e            # corre las pruebas (levanta el servidor solo)
 *   npm run e2e:ver        # igual, con el navegador visible
 *
 * Navegador: usa `CHROME_BIN` o, si existe, el Chromium/Chrome del sistema; si no, el que descargue Playwright
 * (`npx playwright install chromium`).
 */
const puerto = process.env.E2E_PUERTO ?? '5199';
const raiz = resolve(__dirname, '..');
const front = resolve(raiz, 'dist/e2e/browser');
const host = resolve(raiz, '../MS_Brigada_Poda_Gestion/tests/MS_Brigada_Poda_Gestion.E2EHost');

const navegadores = [process.env.CHROME_BIN, '/usr/sbin/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
const executablePath = navegadores.find(ruta => !!ruta && existsSync(ruta));

export default defineConfig({
  testDir: __dirname,
  testMatch: '**/*.spec.ts',
  // Todas las pruebas comparten un solo servidor y un solo «mundo»: se ejecutan una tras otra.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: resolve(raiz, 'playwright-report') }]],
  outputDir: resolve(raiz, 'test-results'),
  use: {
    baseURL: `http://localhost:${puerto}`,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    viewport: { width: 1500, height: 950 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath, args: ['--no-sandbox'] }
  },
  webServer: {
    command: `dotnet run --no-build --project "${host}"`,
    url: `http://localhost:${puerto}/__e2e/salud`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Apagado ordenado: así el servidor borra su base temporal (con SIGKILL quedaría huérfana hasta la siguiente corrida).
    gracefulShutdown: { signal: 'SIGTERM', timeout: 20_000 },
    env: { E2E_PUERTO: puerto, E2E_FRONT: front, ASPNETCORE_ENVIRONMENT: 'Development', Logging__LogLevel__Default: 'Warning' }
  }
});
