import { APIRequestContext, expect, test as base } from '@playwright/test';

/**
 * Los datos **reales** con los que corre la suite (formulario de Snowflake, personas, jerarquía y miembros de la brigada de la
 * configuración de desarrollo). Nada de esto está escrito en el repositorio: se descubre al arrancar preguntándole a la propia
 * aplicación, y las pruebas escogen de aquí a quién usar y qué esperar.
 */
export interface Persona {
  documento: string;
  nombre: string;
}

export interface Lider extends Persona {
  origen: string;
  cargo: string | null;
}

export interface Prop {
  /** ID de respuesta (texto): «13» del formulario o «EI-114» del histórico. */
  id: string;
  actividad: string;
  /** Lo que sugirió el autor en el formulario (código: eliminar, simplificar, aclarar_procedimiento, no_se). */
  camino: string;
  autor: Persona;
  /** El líder que muestra la aplicación desde el principio (el jefe del autor) o `null` si no se puede derivar. */
  lider: Lider | null;
}

export interface Criterio {
  camino?: string;
  /** Por defecto exige líder; `false` pide propuestas sin líder. */
  conLider?: boolean;
  /** Ids que no se pueden repetir. */
  excluir?: string[];
  /** Cada propuesta de un líder distinto. */
  lideresDistintos?: boolean;
  /** `true`: el autor y el líder tienen correo (los avisos por Slack llegan); `false`: el líder no lo tiene. */
  conCorreo?: boolean;
}

export class Mundo {
  constructor(readonly brigada: Persona[], readonly props: Prop[], readonly personas: Persona[], private readonly correos: Set<string>) {}

  tieneCorreo(documento: string): boolean {
    return this.correos.has(documento);
  }

  get b1(): Persona { return this.brigada[0]; }
  get b2(): Persona { return this.brigada[1]; }
  get b3(): Persona { return this.brigada[2]; }

  /** Los miembros en el orden en que el balanceo les reparte propuestas: menos cargados primero y, a igualdad, por cédula (ordinal). */
  get porDocumento(): Persona[] {
    return [...this.brigada].sort((a, b) => (a.documento < b.documento ? -1 : a.documento > b.documento ? 1 : 0));
  }

  esBrigada(documento: string): boolean {
    return this.brigada.some(b => b.documento === documento);
  }

  /** Propuestas aptas para las pruebas: el autor y el líder no son de la brigada y no son la misma persona. */
  private aptas(): Prop[] {
    return this.props.filter(p => !this.esBrigada(p.autor.documento) && (!p.lider || (!this.esBrigada(p.lider.documento) && p.lider.documento !== p.autor.documento)));
  }

  /** `n` propuestas (las de menor id) que cumplen el criterio. Falla con un mensaje claro si la fuente no tiene suficientes. */
  tomar(n: number, criterio: Criterio = {}): Prop[] {
    const conLider = criterio.conLider ?? true;
    const elegidas: Prop[] = [];
    const lideres = new Set<string>();
    for (const p of this.aptas()) {
      if (criterio.excluir?.includes(p.id)) continue;
      if (criterio.camino && p.camino !== criterio.camino) continue;
      if (conLider !== !!p.lider) continue;
      if (criterio.lideresDistintos && p.lider && lideres.has(p.lider.documento)) continue;
      if (criterio.conCorreo === true && !(p.lider && this.tieneCorreo(p.lider.documento) && this.tieneCorreo(p.autor.documento))) continue;
      if (criterio.conCorreo === false && !(p.lider && !this.tieneCorreo(p.lider.documento))) continue;
      elegidas.push(p);
      if (p.lider) lideres.add(p.lider.documento);
      if (elegidas.length === n) return elegidas;
    }

    throw new Error(`La fuente real no tiene ${n} propuestas con ${JSON.stringify(criterio)} (hay ${elegidas.length}).`);
  }

  /** ¿La fuente real tiene al menos una propuesta así? (para omitir una prueba cuando el caso no existe en los datos). */
  hay(criterio: Criterio): boolean {
    try {
      this.tomar(1, criterio);
      return true;
    } catch {
      return false;
    }
  }

  uno(criterio: Criterio = {}): Prop {
    return this.tomar(1, criterio)[0];
  }

  /** Propuestas de un mismo líder (el que más tiene primero con al menos `n`). */
  delMismoLider(n: number, criterio: Criterio = {}): Prop[] {
    const porLider = new Map<string, Prop[]>();
    for (const p of this.aptas()) {
      if (!p.lider || (criterio.camino && p.camino !== criterio.camino)) continue;
      porLider.set(p.lider.documento, [...(porLider.get(p.lider.documento) ?? []), p]);
    }

    const grupo = [...porLider.values()].find(g => g.length >= n);
    if (!grupo) throw new Error(`Ningún líder tiene ${n} propuestas con ${JSON.stringify(criterio)}.`);
    return grupo.slice(0, n);
  }

  /** Cuántas propuestas tiene un líder en el formulario (las aptas y las demás: lo que ve en «Gestionar decisiones»). */
  deLider(documento: string): Prop[] {
    return this.props.filter(p => p.lider?.documento === documento);
  }

  /** `n` líderes reales distintos (no de la brigada), para poner de líder de proyectos. */
  lideres(n: number): Lider[] {
    const vistos = new Map<string, Lider>();
    for (const p of this.props) {
      if (p.lider && !this.esBrigada(p.lider.documento) && !vistos.has(p.lider.documento)) vistos.set(p.lider.documento, p.lider);
      if (vistos.size === n) return [...vistos.values()];
    }

    throw new Error(`La fuente real no tiene ${n} líderes distintos.`);
  }

  /** Otro líder real (de otras propuestas) distinto del de `p` y de la brigada. */
  otroLider(p: Prop, ...tambien: string[]): Lider {
    const l = this.props
      .map(x => x.lider)
      .find((x): x is Lider => !!x && x.documento !== p.lider?.documento && x.documento !== p.autor.documento
        && !this.esBrigada(x.documento) && !tambien.includes(x.documento));
    if (!l) throw new Error('No hay otro líder real para el cambio de líder.');
    return l;
  }

  /** Una persona activa que no es de la brigada ni líder ni autor de ninguna propuesta: ve «Gestionar decisiones» vacía. */
  libre(): Persona {
    const ocupados = new Set<string>([...this.props.flatMap(p => [p.autor.documento, p.lider?.documento ?? ''])]);
    const p = this.personas.find(x => !ocupados.has(x.documento));
    if (!p) throw new Error('No hay una persona sin propuestas para hacer de colaborador.');
    return p;
  }
}

let memoria: Promise<Mundo> | undefined;

/** Pregunta a la aplicación en marcha quién es la brigada y qué propuestas hay (se hace una sola vez por corrida). */
export function descubrir(request: APIRequestContext): Promise<Mundo> {
  memoria ??= (async () => {
    const elenco = await (await request.get('/__e2e/elenco')).json();
    const brigada: Persona[] = elenco.brigada;
    expect(brigada.length, 'La fuente real debe tener al menos 3 miembros de la brigada').toBeGreaterThanOrEqual(3);

    const ingreso = await request.post('/api/auth/login-directo', { data: { documento: brigada[0].documento } });
    expect(ingreso.ok(), 'ingreso del primer miembro de la brigada').toBeTruthy();
    const cabeceras = { Authorization: `Bearer ${(await ingreso.json()).data.accessToken}` };

    const props: Prop[] = [];
    for (let pagina = 1; ; pagina++) {
      const r = await request.get(`/api/propuestas?alcance=backlog&page=${pagina}&pageSize=200`, { headers: cabeceras });
      expect(r.ok(), `backlog página ${pagina}: ${r.status()}`).toBeTruthy();
      const cuerpo = await r.json();
      for (const i of cuerpo.items) {
        props.push({
          id: i.id, actividad: i.actividad ?? '', camino: i.decisionUsuario,
          autor: { documento: i.autor.documento, nombre: i.autor.nombre },
          lider: i.lider ? { documento: i.lider.documento, nombre: i.lider.nombre, origen: i.lider.origen, cargo: i.lider.cargo ?? null } : null
        });
      }
      if (props.length >= cuerpo.total || cuerpo.items.length === 0) break;
    }

    props.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    return new Mundo(brigada, props, elenco.personas, new Set<string>(elenco.conCorreo));
  })();
  return memoria;
}

/** `test` con el fixture `m`: los datos reales descubiertos. */
export const test = base.extend<{ m: Mundo }>({
  m: async ({ request }, use) => {
    await use(await descubrir(request));
  }
});
