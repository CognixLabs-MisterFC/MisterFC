/**
 * Fuente `web_club`: los partidos federados leídos de la web del propio club.
 *
 * ── POR QUÉ ESTA FUENTE ─────────────────────────────────────────────────────────────
 * Desde el 19-12-2026 la API de la FFCV contesta 403 al lector de F-3 (la portada ha
 * puesto un enlace trampa anti-bots). Decisión de Jose ese día: mientras el club no
 * tenga sus códigos, se lee su web, udfonteta.es, que la mantiene el propio club y no
 * tiene API ni acceso a su base. Así que se lee lo único que hay: el JSON que la página
 * lleva incrustado.
 *
 * ── LO QUE HAY AL OTRO LADO, medido el 19-12-2026 ──────────────────────────────────
 * Es una web en Next.js. `/partidos` lleva en `self.__next_f.push([1,"…"])` (el payload
 * de React Server Components, una cadena JSON) un objeto `{"fixtures":[…]}` con TODOS los
 * partidos de los 15 equipos: 319, una sola petición contra las ~443 de la API.
 *
 * Los identificadores son los de la FFCV, comprobado uno a uno ese día:
 *   · `team_id`  = `codequipo` (los 15 = los 15 de `teams.ffcv_team_code`);
 *   · `group_id` = el código de grupo (los 15 = los de la migración 20261119000000);
 *   · `match_id` = el `codacta` (el Senior A del 19-09 a las 19:34 es el 26504790).
 * Eso es lo que hace que cambiar de fuente sea un ajuste: el acta es la clave de
 * idempotencia de los eventos (`events.ffcv_match_code`), así que la misma fila sale por
 * las dos fuentes y no se duplica nada.
 *
 * ── LO QUE NO TRAE ──────────────────────────────────────────────────────────────────
 * Ni clasificación, ni sanciones, ni los partidos del grupo que no son nuestros (así que
 * no sirve para la vista de liga), ni la dirección de los campos: solo su nombre. Y ni
 * un dato de jugadores.
 *
 * ── FALLA CERRADO, como F-3 ─────────────────────────────────────────────────────────
 * Esto lee el HTML de otra web, que puede cambiar sin avisar. Si la forma deja de ser la
 * medida, lo que no puede pasar es que se lea un calendario a medias y se presente como
 * entero. Por eso: sin `fixtures` es fallo; un partido NUESTRO con un campo ilegible es
 * fallo de ese equipo; un equipo pedido sin ningún partido en una carga de temporada es
 * fallo; y un partido cuyo grupo no es el que tenemos guardado es fallo, porque es
 * exactamente el calendario de otro equipo colándose en silencio.
 */

import type { FfcvFallo } from '../client';
import { FFCV_TIEMPO_MAX_MS } from '../client';
import { HORA_DE_RELLENO, limpiarNombreEquipo } from '../calendario';
import { aIsoUtc } from '../fecha';
import type { FfcvFetch } from '../types';
import {
  esDescanso,
  filtrarPendientes,
  type AlcanceLectura,
  type EquipoDeFuente,
  type FuenteFfcv,
  type LecturaDeEquipo,
  type PartidoLeido,
} from './fuente';
import type { SeccionFfcv } from './secciones';

/** Lo que cubre hoy. Ver «LO QUE NO TRAE». */
export const SECCIONES_WEB_CLUB: ReadonlySet<SeccionFfcv> = new Set<SeccionFfcv>([
  'partidos',
  'horarios',
]);

export type ConfigWebClub = {
  /** La raíz de la web del club, p. ej. `https://www.udfonteta.es`. */
  base: string;
  fetchImpl?: FfcvFetch;
  tiempoMaxMs?: number;
};

/** Un partido tal como lo trae la web. Nombres de campo REALES, medidos el 19-12-2026. */
export type PartidoWebCrudo = {
  team_id?: unknown;
  match_id?: unknown;
  group_id?: unknown;
  round?: unknown;
  match_date?: unknown;
  match_time?: unknown;
  venue?: unknown;
  opponent_team_id?: unknown;
  opponent_name?: unknown;
  field_name?: unknown;
  estado?: unknown;
  suspended?: unknown;
  ffcv_sheet_closed?: unknown;
};

/**
 * Junta las cadenas de `self.__next_f.push([1,"…"])`. Cada una es un literal de cadena
 * JSON, así que se decodifica con `JSON.parse` y no a mano.
 */
export function payloadDeNext(html: string): string {
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let out = '';
  for (const m of html.matchAll(re)) {
    try {
      out += JSON.parse(m[1]!) as string;
    } catch {
      // Un trozo ilegible no se salta en silencio: se deja vacío y, si era el de los
      // partidos, `extraerFixtures` dirá que no los encuentra.
    }
  }
  return out;
}

/**
 * El valor JSON (array u objeto) que empieza en `desde`, recortado respetando las
 * cadenas. Null si no cierra.
 */
function valorJsonDesde(texto: string, desde: number): unknown {
  const abre = texto[desde];
  if (abre !== '[' && abre !== '{') return null;
  let prof = 0;
  let enCadena = false;
  let escapado = false;
  for (let i = desde; i < texto.length; i += 1) {
    const c = texto[i];
    if (enCadena) {
      if (escapado) escapado = false;
      else if (c === '\\') escapado = true;
      else if (c === '"') enCadena = false;
      continue;
    }
    if (c === '"') enCadena = true;
    else if (c === '[' || c === '{') prof += 1;
    else if (c === ']' || c === '}') {
      prof -= 1;
      if (prof === 0) {
        try {
          return JSON.parse(texto.slice(desde, i + 1)) as unknown;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** Los `fixtures` del payload, o null si no están o no son un array. */
export function extraerFixtures(payload: string): PartidoWebCrudo[] | null {
  const clave = '"fixtures":';
  const i = payload.indexOf(clave);
  if (i < 0) return null;
  const v = valorJsonDesde(payload, i + clave.length);
  if (!Array.isArray(v)) return null;
  return v.filter((x): x is PartidoWebCrudo => x !== null && typeof x === 'object');
}

function texto(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/**
 * Un partido de la web → el vocabulario de MisterFC. Devuelve el motivo si no se puede
 * leer, para que el fallo diga QUÉ campo estaba mal.
 */
export function mapearPartidoWeb(c: PartidoWebCrudo): PartidoLeido | { motivo: string } {
  const acta = texto(c.match_id)?.trim() ?? '';
  if (!/^\d+$/.test(acta)) return { motivo: `match_id ilegible (${String(c.match_id)})` };

  const jornada = typeof c.round === 'number' ? c.round : Number(texto(c.round));
  if (!Number.isInteger(jornada)) return { motivo: `acta ${acta}: round ilegible` };

  const fecha = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto(c.match_date) ?? '');
  if (!fecha) return { motivo: `acta ${acta}: match_date ilegible (${String(c.match_date)})` };
  const fechaFfcv = `${fecha[3]}/${fecha[2]}/${fecha[1]}`;

  // La hora vacía entra con la de relleno, igual que en F-3 (decisión de Jose del
  // 13-10-2026): una hora sin poner no puede costar el calendario entero.
  const horaCruda = (texto(c.match_time) ?? '').trim();
  const conHora = horaCruda === '' ? null : aIsoUtc(fechaFfcv, horaCruda);
  if (horaCruda !== '' && conHora === null) {
    return { motivo: `acta ${acta}: match_time ilegible (${horaCruda})` };
  }
  const fechaHoraIso = conHora ?? aIsoUtc(fechaFfcv, HORA_DE_RELLENO);
  if (!fechaHoraIso) return { motivo: `acta ${acta}: fecha imposible (${fechaFfcv})` };

  if (c.venue !== 'home' && c.venue !== 'away') {
    return { motivo: `acta ${acta}: venue ilegible (${String(c.venue)})` };
  }
  const rival = limpiarNombreEquipo(texto(c.opponent_name) ?? '');
  if (!rival) return { motivo: `acta ${acta}: sin rival` };

  return {
    acta,
    jornada,
    fechaHoraIso,
    horaDeRelleno: conHora === null,
    enCasa: c.venue === 'home',
    rival,
    codigoRival: texto(c.opponent_team_id)?.trim() ?? '',
    campo: (texto(c.field_name) ?? '').trim(),
    // «Jugado» es el acta cerrada, no la fecha pasada: un partido de ayer sin acta puede
    // ser un aplazado, y ese es justo el que hay que seguir mirando.
    jugado: c.ffcv_sheet_closed === true,
    suspendido: c.suspended === true || c.estado === 'suspendido',
  };
}

/**
 * Reparte los partidos de la web por equipo. Pura: es lo que se prueba con el payload
 * real, sin red.
 */
export function repartirPorEquipo(
  fixtures: readonly PartidoWebCrudo[],
  equipos: readonly EquipoDeFuente[],
  alcance: AlcanceLectura,
): Map<string, LecturaDeEquipo> {
  const out = new Map<string, LecturaDeEquipo>();
  for (const eq of equipos) {
    const suyos = fixtures.filter((f) => texto(f.team_id) === eq.codigoEquipo);

    let fallo: FfcvFallo | null = null;
    const partidos: PartidoLeido[] = [];
    for (const f of suyos) {
      const grupo = texto(f.group_id);
      if (grupo !== eq.grupo) {
        fallo = {
          motivo: 'api',
          detalle: `web del club: el equipo ${eq.codigoEquipo} trae el acta ${String(f.match_id)} del grupo ${String(grupo)} y el suyo es el ${eq.grupo}`,
        };
        break;
      }
      const p = mapearPartidoWeb(f);
      if ('motivo' in p) {
        fallo = { motivo: 'api', detalle: `web del club: ${p.motivo}` };
        break;
      }
      if (esDescanso(p)) continue;
      partidos.push(p);
    }

    // Cero partidos en una carga de temporada no es un calendario vacío: es una lectura
    // que no vale (la misma regla de F-3). En `pendientes` sí puede no haber nada que
    // traer: un descanso, o el final de la temporada.
    if (!fallo && partidos.length === 0 && alcance.tipo === 'temporada') {
      fallo = {
        motivo: 'api',
        detalle: `web del club: el equipo ${eq.codigoEquipo} no tiene ningún partido`,
      };
    }

    if (fallo) {
      out.set(eq.codigoEquipo, { ok: false, fallo });
      continue;
    }
    const elegidos =
      alcance.tipo === 'temporada' ? partidos : filtrarPendientes(partidos, alcance.ahoraIso);
    out.set(eq.codigoEquipo, { ok: true, datos: elegidos });
  }
  return out;
}

/** Descarga `/partidos` y devuelve sus `fixtures`, o el fallo con nombre. */
export async function leerFixturesWebClub(
  cfg: ConfigWebClub,
): Promise<{ ok: true; datos: PartidoWebCrudo[] } | { ok: false; fallo: FfcvFallo }> {
  const doFetch = cfg.fetchImpl ?? (globalThis.fetch as FfcvFetch);
  const tiempoMaxMs = cfg.tiempoMaxMs ?? FFCV_TIEMPO_MAX_MS;
  const url = `${cfg.base.replace(/\/+$/, '')}/partidos`;

  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), tiempoMaxMs);
  let html: string;
  try {
    const res = await doFetch(url, { method: 'GET', signal: corte.signal });
    if (!res.ok) return { ok: false, fallo: { motivo: 'http', status: res.status } };
    html = await res.text();
  } catch (e) {
    const detalle = corte.signal.aborted ? `sin respuesta en ${tiempoMaxMs} ms` : String(e);
    return { ok: false, fallo: { motivo: 'degradado', intentos: 1, detalle } };
  } finally {
    clearTimeout(reloj);
  }

  const fixtures = extraerFixtures(payloadDeNext(html));
  if (!fixtures) {
    return {
      ok: false,
      fallo: {
        motivo: 'no_json',
        detalle: 'web del club: la página de partidos no lleva `fixtures` (¿ha cambiado la web?)',
      },
    };
  }
  return { ok: true, datos: fixtures };
}

export function crearFuenteWebClub(cfg: ConfigWebClub): FuenteFfcv {
  return {
    id: 'web_club',
    cubre: SECCIONES_WEB_CLUB,
    leerPartidos: async (equipos, alcance) => {
      const r = await leerFixturesWebClub(cfg);
      if (!r.ok) {
        // Una sola página para todos: si no se lee, no se lee para ninguno, y cada
        // equipo lo dice con el mismo motivo.
        return new Map(equipos.map((e) => [e.codigoEquipo, { ok: false, fallo: r.fallo }]));
      }
      return repartirPorEquipo(r.datos, equipos, alcance);
    },
  };
}
