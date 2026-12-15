import { APIRequestContext, expect, Locator, Page } from '@playwright/test';

/**
 * Elenco sintético de las pruebas (ninguna persona real); es el mismo del servidor de pruebas (`Mundo.cs`) y de
 * `docs/casos_de_prueba_e2e.md`.
 */
export const E = {
  brigada1: '7000001',
  brigada2: '7000002',
  brigada3: '7000003',
  lider1: '8000001',
  lider2: '8000002',
  lider3: '8000003',
  autor1: '9000001',
  autor2: '9000002',
  autor3: '9000003',
  autorSinJefe: '9000004',
  colaborador: '9000099'
} as const;

export const NOMBRE = {
  [E.brigada1]: 'Brigada Uno',
  [E.brigada2]: 'Brigada Dos',
  [E.brigada3]: 'Brigada Tres',
  [E.lider1]: 'Lider Uno',
  [E.lider2]: 'Lider Dos',
  [E.lider3]: 'Lider Tres',
  [E.autor1]: 'Autora Reservada Uno'
} as Record<string, string>;

export const CORREO = {
  brigada1: 'brigada1@ejemplo.invalid',
  brigada2: 'brigada2@ejemplo.invalid',
  brigada3: 'brigada3@ejemplo.invalid',
  lider1: 'lider1@ejemplo.invalid',
  lider3: 'lider3@ejemplo.invalid',
  autor1: 'autor1@ejemplo.invalid'
} as const;

/** Lo que sugiere el autor, tal como lo escribe el formulario. */
export const SUGIERE = {
  eliminar: 'Eliminar',
  simplificar: 'Simplificar - Optimizar',
  automatizar: 'Automatizar',
  aclarar: 'Aclarar procedimiento',
  noSe: 'No sé'
} as const;

export interface RespuestaE2E {
  id: number;
  autor: string;
  camino?: string;
  actividad?: string;
  nombreAutor?: string;
}

// ------------------------------------------------------------------------------------------------ servidor de pruebas

async function enviar(request: APIRequestContext, ruta: string, cuerpo?: unknown): Promise<void> {
  const respuesta = await request.post(`/__e2e/${ruta}`, cuerpo === undefined ? {} : { data: cuerpo });
  expect(respuesta.ok(), `/__e2e/${ruta} respondió ${respuesta.status()}`).toBeTruthy();
}

/** Deja el mundo como al inicio: base vacía con los catálogos, el elenco completo y ninguna respuesta del formulario. */
export const reiniciar = (request: APIRequestContext) => enviar(request, 'reiniciar');
export const poner = (request: APIRequestContext, respuestas: RespuestaE2E[]) => enviar(request, 'respuestas', respuestas);
export const organizacion = (request: APIRequestContext, cuerpo: { falla?: boolean; jefes?: Record<string, string> }) =>
  enviar(request, 'organizacion', cuerpo);
export const miembros = (request: APIRequestContext, lista: { documento: string; nombre: string }[]) => enviar(request, 'miembros', lista);
export const fuente = (request: APIRequestContext, cuerpo: { caida?: boolean; desactualizada?: boolean }) => enviar(request, 'fuente', cuerpo);
export const slackFallan = (request: APIRequestContext, correos: string[]) => enviar(request, 'slack/fallan', correos);

export interface MensajeSlack {
  correo: string;
  texto: string;
}

/** Los DM que la aplicación envió (los captura el servidor de pruebas; no sale nada a Slack). */
export async function slack(request: APIRequestContext): Promise<MensajeSlack[]> {
  return (await request.get('/__e2e/slack')).json();
}

export async function estado(request: APIRequestContext): Promise<{ fichas: number; eventos: number; refrescos: number }> {
  return (await request.get('/__e2e/estado')).json();
}

/** Mensajes de Slack para un correo. */
export const dmPara = (mensajes: MensajeSlack[], correo: string) => mensajes.filter(m => m.correo === correo);

// ------------------------------------------------------------------------------------------------ sesión y navegación

/** Inicia sesión por la pantalla de ingreso (proveedor simulado: solo la cédula). */
export async function entrarComo(page: Page, documento: string): Promise<void> {
  await page.goto('/login');
  await page.getByPlaceholder('12345678').fill(documento);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.locator('.app-sidebar')).toBeVisible();
}

export async function cerrarSesion(page: Page): Promise<void> {
  await page.getByTitle('Cerrar sesion').click();
  await expect(page).toHaveURL(/\/login/);
}

/** Cambia de usuario en el mismo navegador: cierra sesión y entra con otra cédula. */
export async function cambiarA(page: Page, documento: string): Promise<void> {
  await cerrarSesion(page);
  await entrarComo(page, documento);
}

/** Etiquetas del menú lateral visibles para el usuario. */
export async function menu(page: Page): Promise<string[]> {
  const enlaces = page.getByRole('navigation', { name: 'Navegacion principal' }).getByRole('link');
  await expect(enlaces.first()).toBeVisible();
  return (await enlaces.evaluateAll(es => es.map(e => e.getAttribute('aria-label') ?? ''))).sort();
}

export async function irAlMenu(page: Page, etiqueta: string): Promise<void> {
  await page.getByRole('navigation', { name: 'Navegacion principal' }).getByRole('link', { name: etiqueta, exact: true }).click();
}

export async function abrirBacklog(page: Page): Promise<void> {
  await page.goto('/backlog');
  await expect(page.getByRole('heading', { name: 'Backlog' }).or(page.locator('.backlog-gestion'))).toBeVisible();
  await esperarTabla(page);
}

export async function abrirMisDecisiones(page: Page): Promise<void> {
  await page.goto('/mis-decisiones');
  await expect(page.locator('.mis-decisiones')).toBeVisible();
  await esperarTabla(page);
}

export async function esperarTabla(page: Page): Promise<void> {
  await expect(page.locator('.placeholder')).toHaveCount(0);
}

/** Las filas de propuestas de la tabla (sin las de grupo ni la de «vacío»). */
export const filas = (page: Page): Locator => page.locator('tbody tr').filter({ has: page.getByRole('link', { name: /^\d+$/ }) });

/** La fila de una propuesta en la tabla (backlog o «Mis decisiones»), por su ID de Forms. */
export const fila = (page: Page, id: number): Locator =>
  page.locator('tbody tr').filter({ has: page.getByRole('link', { name: String(id), exact: true }) });

export async function abrirDetalle(page: Page, id: number): Promise<void> {
  await page.goto(`/propuesta/${id}`);
  await expect(page.getByRole('heading', { name: `Propuesta #${id}` })).toBeVisible();
}

// ------------------------------------------------------------------------------------------------ el detalle de la propuesta

const tarjeta = (page: Page, titulo: string) =>
  page.locator('.card').filter({ has: page.locator('.card-header', { hasText: titulo }) });

export const tarjetaDecisiones = (page: Page) => tarjeta(page, 'Decisiones');
export const tarjetaImpacto = (page: Page) => tarjeta(page, 'Impacto y cierre');
export const tarjetaLider = (page: Page) => tarjeta(page, 'Líder y responsable');
export const tarjetaProyecto = (page: Page) => tarjeta(page, 'Proyecto');
export const tarjetaSeguimientos = (page: Page) => tarjeta(page, 'Seguimientos');
export const tarjetaLinea = (page: Page) => tarjeta(page, 'Línea de tiempo');

/** Valor de un dato del detalle («Decisión final», «Líder»…): el texto de su `<dd>`. */
export const dato = (zona: Locator, titulo: string) => zona.locator('dt', { hasText: titulo }).locator('xpath=following-sibling::dd[1]');

/** Registra la decisión de la brigada desde el detalle (etiqueta: «Eliminar», «Aclarar procedimiento»…). */
export async function decidirBrigada(page: Page, etiqueta: string): Promise<void> {
  await page.locator('#dec-brigada').selectOption({ label: etiqueta });
  await page.locator('.input-group', { has: page.locator('#dec-brigada') }).getByRole('button', { name: 'Registrar' }).click();
}

export async function decidirLider(page: Page, etiqueta: string): Promise<void> {
  await page.locator('#dec-lider').selectOption({ label: etiqueta });
  await page.locator('.input-group', { has: page.locator('#dec-lider') }).getByRole('button', { name: 'Registrar' }).click();
}

export async function confirmar(page: Page, etiqueta: string): Promise<void> {
  await page.getByLabel('Confirmación').selectOption({ label: etiqueta });
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
}

/** Espera a que la línea de tiempo muestre un evento con ese texto (etiqueta o descripción). */
export const eventoVisible = (page: Page, texto: string | RegExp) => tarjetaLinea(page).locator('.linea li', { hasText: texto });

/** Las etiquetas de los eventos de la línea de tiempo, en el orden en que se muestran. */
export async function etiquetasDeLinea(page: Page): Promise<string[]> {
  return (await tarjetaLinea(page).locator('.linea li .fw-semibold').allTextContents()).map(t => t.trim());
}

/** Atajo (por la API): deja una propuesta en proceso con decisión final «eliminar» (el líder coincide con el autor). */
export async function conDecisionFinal(request: APIRequestContext, id = 150): Promise<void> {
  await poner(request, [{ id, autor: E.autor1, camino: SUGIERE.eliminar, actividad: 'Pegar datos a mano' }]);
  await (await comoApi(request, E.lider1)).decisionLider(id, 'eliminar');
}

/** Mensaje de SweetAlert abierto (errores y confirmaciones de la aplicación). */
export const aviso = (page: Page) => page.locator('.swal2-popup');

// ------------------------------------------------------------------------------------------------ preparar datos por la API

/**
 * Atajos para **dejar listo** un escenario con la API real, como lo haría otra persona (el «dado que» de cada prueba). Lo que la prueba
 * verifica, en cambio, se hace siempre por la pantalla.
 */
export async function comoApi(request: APIRequestContext, documento: string) {
  const ingreso = await request.post('/api/auth/login-directo', { data: { documento } });
  expect(ingreso.ok(), `login-directo de ${documento}`).toBeTruthy();
  const token = (await ingreso.json()).data.accessToken as string;
  const cabeceras = { Authorization: `Bearer ${token}` };

  const llamar = async (metodo: string, ruta: string, data?: unknown) => {
    const respuesta = await request.fetch(ruta, { method: metodo, headers: cabeceras, data });
    expect(respuesta.ok(), `${metodo} ${ruta} → ${respuesta.status()} ${await respuesta.text()}`).toBeTruthy();
    const texto = await respuesta.text();
    return texto ? JSON.parse(texto) : undefined;
  };

  return {
    decisionBrigada: (id: number, camino: string) => llamar('PATCH', `/api/propuestas/${id}/decision-brigada`, { camino }),
    decisionLider: (id: number, camino: string) => llamar('PATCH', `/api/propuestas/${id}/decision-lider`, { camino }),
    confirmar: (id: number, camino: string) => llamar('POST', `/api/propuestas/${id}/confirmacion`, { camino }),
    impacto: (id: number, cantidadPersonas: number, horasMes: number) => llamar('PATCH', `/api/propuestas/${id}/impacto`, { cantidadPersonas, horasMes }),
    cerrar: (id: number) => llamar('POST', `/api/propuestas/${id}/cerrar`, {}),
    responsable: (id: number, documentoResponsable: string) => llamar('PATCH', `/api/propuestas/${id}/responsable`, { documento: documentoResponsable }),
    lider: (id: number, documentoLider: string) => llamar('PATCH', `/api/propuestas/${id}/lider`, { documento: documentoLider }),
    proyecto: (id: number, idProyecto: number | null) => llamar('PUT', `/api/propuestas/${id}/proyecto`, { idProyecto }),
    comentar: (id: number, comentario: string) => llamar('POST', `/api/propuestas/${id}/comentarios`, { comentario }),
    seguimiento: (cuerpo: { idPropuesta?: number; idProyecto?: number; titulo: string; fechaProgramada: string; documentoResponsable?: string }) =>
      llamar('POST', '/api/seguimientos', cuerpo),
    async crearProyecto(nombre: string, tipo: 'organizacional' | 'brigada', documentoLider: string): Promise<number> {
      const tipos = await llamar('GET', '/api/tipos-proyecto');
      const idTipoProyecto = tipos.items.find((t: { codigo: string }) => t.codigo === tipo).id;
      return (await llamar('POST', '/api/proyectos', { nombre, idTipoProyecto, documentoLider })).id;
    }
  };
}

/** El buscador de personas del detalle (líder): el campo de texto, no su contenedor. */
export const buscadorDeLider = (page: Page): Locator => page.getByLabel('Buscar a quién asignar como líder…');

/** Elige en un `<select>` la opción cuyo texto **contiene** `texto` (Playwright solo admite el texto completo). */
export async function elegir(select: Locator, texto: string): Promise<void> {
  const opcion = select.locator('option', { hasText: texto }).first();
  await opcion.waitFor({ state: 'attached' });
  await select.selectOption({ value: (await opcion.getAttribute('value')) ?? '' });
}

/** «Cerrar propuesta» del detalle, con la confirmación que pide la aplicación. */
export async function cerrarPropuesta(page: Page): Promise<void> {
  await tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' }).click();
  await aviso(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
}

/** «Cambiar el líder» del detalle: busca a la persona, la elige y acepta la confirmación. */
export async function cambiarLider(page: Page, nombre: string): Promise<void> {
  await buscadorDeLider(page).fill(nombre);
  await page.getByRole('option', { name: new RegExp(nombre) }).click();
  await aviso(page).getByRole('button', { name: 'Asignar', exact: true }).click();
}
