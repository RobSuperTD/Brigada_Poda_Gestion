import { APIRequestContext, expect, Locator, Page } from '@playwright/test';
import { Prop } from './mundo';

export { test, Mundo } from './mundo';
export type { Persona, Prop } from './mundo';

/** Cómo se llama cada decisión en pantalla (las del formulario y las de la brigada o el líder). */
export const ETIQUETA: Record<string, string> = {
  eliminar: 'Eliminar',
  automatizar: 'Simplificar',   // R-DEC-10: lo que era «Automatizar» se lee como «Simplificar»
  simplificar: 'Simplificar',
  aclarar_procedimiento: 'Aclarar procedimiento',
  mantener: 'Mantener',
  no_se: 'No sé'
};

/** El código de cada decisión, por su etiqueta en pantalla (el que usa el modal del líder). */
export const CODIGO: Record<string, string> = {
  'Eliminar': 'eliminar',
  'Simplificar': 'simplificar',
  'Aclarar procedimiento': 'aclarar_procedimiento',
  'Mantener': 'mantener'
};

// ------------------------------------------------------------------------------------------------ servidor de pruebas

/** Deja la base temporal como recién creada: sin fichas, eventos, proyectos ni seguimientos (con los catálogos). */
export async function reiniciar(request: APIRequestContext): Promise<void> {
  const respuesta = await request.post('/__e2e/reiniciar', {});
  expect(respuesta.ok(), `/__e2e/reiniciar respondió ${respuesta.status()}`).toBeTruthy();
}

/** Cuántas fichas y eventos hay en la base de gestión (para comprobar que consultar no escribe nada). */
export async function estado(request: APIRequestContext): Promise<{ fichas: number; eventos: number }> {
  return (await request.get('/__e2e/estado')).json();
}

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

export async function abrirGestionarDecisiones(page: Page): Promise<void> {
  await page.goto('/gestionar-decisiones');
  await expect(page.locator('.gestionar-decisiones')).toBeVisible();
  await esperarTabla(page);
}

export async function esperarTabla(page: Page): Promise<void> {
  await expect(page.locator('app-loader')).toHaveCount(0, { timeout: 30_000 });   // las fuentes reales pueden tardar
}

/** Las filas de propuestas de la tabla (sin las de grupo ni la de «vacío»). */
export const filas = (page: Page): Locator => page.locator('tbody tr').filter({ has: page.getByRole('link', { name: /^\d+$/ }) });

/** La fila de una propuesta en la tabla (backlog o «Gestionar decisiones»), por su ID de Forms. */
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

/** El modal abierto (confirmaciones, formularios y seguimientos). */
export const modal = (page: Page): Locator => page.locator('.modal.d-block');

/** Acepta el modal de confirmación pulsando su botón principal («Registrar», «Cerrar propuesta», «Asignar»…). */
export async function confirmarModal(page: Page, boton: string): Promise<void> {
  await modal(page).getByRole('button', { name: boton, exact: true }).click();
}

/** Registra la decisión de la brigada desde el detalle (etiqueta: «Eliminar», «Aclarar procedimiento»…) y acepta la confirmación. */
export async function decidirBrigada(page: Page, etiqueta: string): Promise<void> {
  await page.locator('#dec-brigada').selectOption({ label: etiqueta });
  await page.locator('.input-group', { has: page.locator('#dec-brigada') }).getByRole('button', { name: 'Registrar' }).click();
  await confirmarModal(page, 'Registrar');
}

/** Abre el modal de decisión del líder (en el detalle o en «Gestionar decisiones»). */
export async function abrirDecisionLider(page: Page, alcance?: Locator): Promise<void> {
  await (alcance ?? page).getByRole('button', { name: 'Decidir', exact: true }).click();
  await expect(modal(page)).toContainText('No menciones al autor de la propuesta');
}

/** Llena el modal de decisión del líder (decisión, justificación y estimación) y lo confirma. */
export async function llenarDecisionLider(page: Page, etiqueta: string): Promise<void> {
  const dialogo = modal(page);
  await dialogo.locator(`#dl-${CODIGO[etiqueta]}`).check();
  await dialogo.locator('#dl-justificacion').fill('La actividad no aporta valor al proceso.');
  await dialogo.locator('#dl-personas').fill('3');
  await dialogo.locator('#dl-horas').fill('12.5');

  await dialogo.getByRole('button', { name: 'Continuar', exact: true }).click();
  await confirmarModal(page, 'Registrar decisión');
}

/**
 * La decisión del líder: abre el modal (en el detalle o en «Gestionar decisiones»), elige la decisión, deja la
 * justificación y la estimación de coste laboral —obligatorias— y confirma.
 */
export async function decidirLider(page: Page, etiqueta: string, alcance?: Locator): Promise<void> {
  await abrirDecisionLider(page, alcance);
  await llenarDecisionLider(page, etiqueta);
}

export async function confirmar(page: Page, etiqueta: string): Promise<void> {
  await page.getByLabel('Confirmación').selectOption({ label: etiqueta });
  await page.locator('.input-group', { has: page.getByLabel('Confirmación') }).getByRole('button', { name: 'Confirmar', exact: true }).click();
  await confirmarModal(page, 'Confirmar');
}

/** Espera a que la línea de tiempo muestre un evento con ese texto (etiqueta o descripción). */
export const eventoVisible = (page: Page, texto: string | RegExp) => tarjetaLinea(page).locator('.linea li', { hasText: texto });

/** Las etiquetas de los eventos de la línea de tiempo, en el orden en que se muestran. */
export async function etiquetasDeLinea(page: Page): Promise<string[]> {
  return (await tarjetaLinea(page).locator('.linea li .fw-semibold').allTextContents()).map(t => t.trim());
}

/** Atajo (por la API): deja una propuesta en proceso con decisión final: su líder decide lo mismo que sugirió el autor. */
export async function conDecisionFinal(request: APIRequestContext, p: Prop): Promise<void> {
  await (await comoApi(request, p.lider!.documento)).decisionLider(p.id, p.camino);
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
    decisionLider: (id: number, camino: string) =>
      llamar('PATCH', `/api/propuestas/${id}/decision-lider`, {
        camino,
        justificacion: 'La actividad no aporta valor al proceso (preparado por la prueba).',
        cantidadPersonas: 3,
        horasMes: 12.5
      }),
    confirmar: (id: number, camino: string) => llamar('POST', `/api/propuestas/${id}/confirmacion`, { camino }),
    /** Impacto y cierre en un solo paso: personas y horas/mes por persona, obligatorias siempre. */
    cerrar: (id: number, cantidadPersonas: number, horasMes: number) =>
      llamar('POST', `/api/propuestas/${id}/cerrar`, { cantidadPersonas, horasMes }),
    pasarSeguimiento: (id: number, fechaSeguimiento?: string) =>
      llamar('POST', `/api/propuestas/${id}/pasar-seguimiento`, fechaSeguimiento ? { fechaSeguimiento } : {}),
    responsable: (id: number, documentoResponsable: string) => llamar('PATCH', `/api/propuestas/${id}/responsable`, { documento: documentoResponsable }),
    lider: (id: number, documentoLider: string) => llamar('PATCH', `/api/propuestas/${id}/lider`, { documento: documentoLider }),
    proyecto: (id: number, idProyecto: number | null) => llamar('PUT', `/api/propuestas/${id}/proyecto`, { idProyecto }),
    comentar: (id: number, comentario: string) => llamar('POST', `/api/propuestas/${id}/comentarios`, { comentario }),
    seguimiento: (cuerpo: { idPropuesta: number; titulo: string; fechaProgramada: string; incluyeLider?: boolean }) =>
      llamar('POST', '/api/seguimientos', { incluyeLider: true, ...cuerpo }),
    async crearProyecto(nombre: string, tipo: 'organizacional' | 'brigada', documentoLider: string): Promise<number> {
      const tipos = await llamar('GET', '/api/tipos-proyecto');
      const idTipoProyecto = tipos.items.find((t: { codigo: string }) => t.codigo === tipo).id;
      return (await llamar('POST', '/api/proyectos', { nombre, idTipoProyecto, documentoLider })).id;
    }
  };
}

/** El buscador de personas del detalle (líder): el campo de texto, no su contenedor. */
export const buscadorDeLider = (page: Page): Locator => page.getByLabel('Buscar un líder por nombre, cargo o cédula…');

/** Elige en un `<select>` la opción cuyo texto **contiene** `texto` (Playwright solo admite el texto completo). */
export async function elegir(select: Locator, texto: string): Promise<void> {
  const opcion = select.locator('option', { hasText: texto }).first();
  await opcion.waitFor({ state: 'attached' });
  await select.selectOption({ value: (await opcion.getAttribute('value')) ?? '' });
}

/** «Cerrar propuesta» del detalle, con la confirmación que pide la aplicación. */
export async function cerrarPropuesta(page: Page): Promise<void> {
  await tarjetaImpacto(page).getByRole('button', { name: 'Cerrar propuesta' }).click();
  await confirmarModal(page, 'Cerrar propuesta');
}

/**
 * Llena el bloque «Impacto y cierre» del detalle: personas afectadas y horas al mes por persona. Las dos son
 * obligatorias siempre (tanda 4, R-IMP-02).
 */
export async function llenarImpacto(page: Page, personas: string, horas: string): Promise<void> {
  await tarjetaImpacto(page).getByLabel('Personas afectadas').fill(personas);
  await tarjetaImpacto(page).getByLabel('Horas al mes por persona').fill(horas);
}

/**
 * «Pasar a seguimiento» del detalle: abre el modal, deja la fecha y la hora que propone la aplicación y
 * confirma. La fecha solo se cambia si se pide (para probar una fecha propia).
 */
export async function pasarASeguimiento(page: Page, fecha?: string): Promise<void> {
  await page.getByRole('button', { name: 'Pasar a seguimiento' }).click();
  await expect(modal(page)).toContainText('Se creará un seguimiento a 30 días');
  if (fecha) await modal(page).locator('#fecha-seguimiento').fill(fecha);
  await confirmarModal(page, 'Pasar a seguimiento');
}

/** «Cambiar el líder» del detalle: busca a la persona, la elige y acepta la confirmación. */
export async function cambiarLider(page: Page, nombre: string): Promise<void> {
  await buscadorDeLider(page).fill(nombre);
  await page.getByRole('option').filter({ hasText: nombre }).first().click();
  await confirmarModal(page, 'Asignar');
}

/** Elige un proyecto en el selector del detalle (o «Sin proyecto») y acepta la confirmación («Asociar» o «Quitar»). */
export async function elegirProyecto(page: Page, nombre: string): Promise<void> {
  await page.locator('#proyecto').click();
  await page.getByRole('option').filter({ hasText: nombre }).first().click();
  await confirmarModal(page, nombre === 'Sin proyecto' ? 'Quitar' : 'Asociar');
}

/** Elige a una persona en un selector de personas: clic en el campo (se despliegan las opciones) y clic en la opción. */
export async function elegirPersona(page: Page, campo: Locator, nombre: string): Promise<void> {
  await campo.click();
  await page.getByRole('option').filter({ hasText: nombre }).first().click();
}

/** Confirma el modal de «Asignar»/«Reasignar el responsable». */
export const confirmarResponsable = (page: Page, boton: 'Asignar' | 'Reasignar') => confirmarModal(page, boton);
