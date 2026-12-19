/**
 * EL PORTAL FEDERADO de /platform: qué escribe cada sección y con qué reglas.
 *
 * ── LAS REGLAS, de Jose (19-12-2026), tras medir la web del club contra producción ──
 * La medición: con la web como fuente, el repaso del importador vaciaba la dirección de
 * 317 de 322 partidos (la web no la trae), reescribía la hora de 109 partidos ya jugados
 * y daba de alta otra vez 5 actas pasadas. Sus respuestas, literales:
 *
 *  a · «La web del club solo toca los partidos por jugar; los jugados ni se repasan ni
 *      se dan de alta.»  → `SOLO_POR_JUGAR`.
 *  b · «Ninguna fuente borra lo que no trae.»  → `parcheDeLaFuente` deja fuera la
 *      columna que la fuente da vacía, y la hora de relleno no pisa una hora de verdad.
 *  c · «Que mande en todo: fecha, hora, campo, rival y título.»  → en `partidos` la
 *      fuente sobrescribe las columnas de `COLUMNAS_DE_LA_FFCV`.
 *  · «Los 9 partidos que la web no publica déjalos como están, no los borres.» → aquí
 *    no hay ningún `delete`: un evento que la fuente no trae no se mira siquiera.
 *
 * ── QUÉ ESCRIBE CADA SECCIÓN ────────────────────────────────────────────────────────
 *  · partidos: da de alta lo que falta y repasa lo que hay (las seis columnas).
 *  · horarios: solo repasa la fecha y la hora de lo que ya hay. No da de alta: un
 *    partido nuevo es cosa de `partidos`.
 *  · campos: solo repasa el campo y su dirección de lo que ya hay.
 * Resultados, clasificaciones y sanciones no escriben nada: ninguna fuente las cubre
 * hoy (ver `fuentes/fuente.ts`), así que la pantalla las pinta apagadas.
 *
 * Todo lo demás de F-4 sigue: aislar por equipo, insertar de una en una, el 23505 como
 * «ya estaba», y no tocar nunca notas, aprobación ni cancelación.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/types';
import { zonedFields } from '../events/tz';
import { TIMEZONE_OLA1 } from '../events/types';
import {
  COLUMNAS_DE_LA_FFCV,
  filaDeEvento,
  revisarPartido,
  type ColumnaDeLaFfcv,
  type EquipoParaImportar,
  type EventoExistente,
  type ResumenEquipo,
} from './importar';
import { direccionDeMapa, direccionesConCampoPropio } from './campos';
import type { FfcvConfig } from './client';
import type { PartidoFfcv } from './types';
import type { AlcanceLectura, FuenteFfcv, FuenteFfcvId } from './fuentes/fuente';
import { SECCIONES_API_FFCV } from './fuentes/api-ffcv';
import { SECCIONES_WEB_CLUB } from './fuentes/web-club';
import type { SeccionFfcv } from './fuentes/secciones';

type Cliente = SupabaseClient<Database>;
type FilaEvento = Database['public']['Tables']['events']['Insert'];

/** Las secciones que escriben en `events`. Las otras tres no tienen nada que escribir. */
export const SECCIONES_QUE_ESCRIBEN = ['partidos', 'horarios', 'campos'] as const;
export type SeccionQueEscribe = (typeof SECCIONES_QUE_ESCRIBEN)[number];

/** Las columnas que cada sección puede sobrescribir en un partido que ya existe. */
export const COLUMNAS_DE_LA_SECCION: Record<SeccionQueEscribe, readonly ColumnaDeLaFfcv[]> = {
  partidos: COLUMNAS_DE_LA_FFCV,
  horarios: ['starts_at'],
  campos: ['location_name', 'location_address'],
};

/** Solo `partidos` da de alta. */
export const SECCION_DA_DE_ALTA: Record<SeccionQueEscribe, boolean> = {
  partidos: true,
  horarios: false,
  campos: false,
};

/**
 * Regla a (Jose, 19-12-2026). Va por FUENTE y no por sección porque lo que la motivó
 * es la fuente: la web no coincide con lo ya jugado. La API escribe también lo jugado,
 * como hacía el botón de Calendario.
 */
export const SOLO_POR_JUGAR: Record<FuenteFfcvId, boolean> = {
  web_club: true,
  api_ffcv: false,
};

/**
 * Lo que cubre cada fuente, sin tener que construirla: la pantalla lo necesita para
 * apagar botones aunque el club aún no tenga guardada la web. Son las MISMAS constantes
 * que declara cada fuente (un test lo ata), no una lista aparte.
 */
export const CUBRE_DE_LA_FUENTE: Record<FuenteFfcvId, ReadonlySet<SeccionFfcv>> = {
  web_club: SECCIONES_WEB_CLUB,
  api_ffcv: SECCIONES_API_FFCV,
};

export function esSeccionQueEscribe(s: SeccionFfcv): s is SeccionQueEscribe {
  return (SECCIONES_QUE_ESCRIBEN as readonly string[]).includes(s);
}

/**
 * ¿Se puede lanzar esta sección con esta fuente? La pantalla lo usa para apagar el
 * botón y el servidor lo vuelve a preguntar, porque apagar un botón no es una puerta.
 */
export function seccionEjecutable(
  fuente: Pick<FuenteFfcv, 'cubre'>,
  seccion: SeccionFfcv,
): seccion is SeccionQueEscribe {
  return esSeccionQueEscribe(seccion) && fuente.cubre.has(seccion);
}

export type ResumenSincronizacion = ResumenEquipo & {
  /** Partidos jugados que la fuente traía y que no se han tocado (regla a). */
  jugadosSinTocar: number;
};

type Parche = Partial<Pick<FilaEvento, ColumnaDeLaFfcv>>;

/** El día en Madrid de un instante, `AAAA-MM-DD`. */
function diaEnMadrid(iso: string): string | null {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  const z = zonedFields(d, TIMEZONE_OLA1);
  return `${z.year}-${String(z.month + 1).padStart(2, '0')}-${String(z.day).padStart(2, '0')}`;
}

/**
 * El parche que la fuente pide para un partido que ya existe, con la regla b aplicada:
 * una columna que la fuente da vacía NO entra, así que no puede borrar lo que hay.
 *
 * La hora de relleno es la misma regla en otra forma: la fuente da el día pero no la
 * hora. Si el día es el mismo que ya hay, la hora guardada se queda; si el día ha
 * cambiado, entra el día nuevo con la hora de relleno, porque la hora vieja era de otro
 * día y ya no dice nada.
 */
export function parcheDeLaFuente(
  existente: Pick<EventoExistente, 'starts_at'>,
  fila: Pick<FilaEvento, ColumnaDeLaFfcv>,
  columnas: readonly ColumnaDeLaFfcv[],
  horaDeRelleno: boolean,
): Parche {
  const parche: Parche = {};
  for (const c of columnas) {
    const v = fila[c];
    if (v === null || v === undefined) continue;
    if (typeof v === 'string' && v.trim() === '') continue;
    if (c === 'starts_at' && horaDeRelleno) {
      const mismoDia = diaEnMadrid(existente.starts_at) === diaEnMadrid(String(v));
      if (mismoDia) continue;
    }
    (parche as Record<string, unknown>)[c] = v;
  }
  return parche;
}

const NOMBRE_DEL_CAMBIO: Record<ColumnaDeLaFfcv, string> = {
  starts_at: 'fecha',
  title: 'titulo',
  location_name: 'campo',
  location_address: 'direccion',
  opponent_name: 'rival',
  ffcv_round: 'jornada',
};

/**
 * Qué columnas del parche cambian algo de verdad.
 *
 * `starts_at` se compara como INSTANTE, no como texto: la base devuelve
 * `2026-10-18T08:30:00+00:00` y nosotros construimos `2026-10-18T08:30:00.000Z`, el mismo
 * momento en dos cadenas. Compararlas como texto marcaría todos los partidos como
 * cambiados en cada pasada.
 */
export function cambiosDelParche(existente: EventoExistente, parche: Parche): string[] {
  const cambios: string[] = [];
  for (const c of COLUMNAS_DE_LA_FFCV) {
    if (!(c in parche)) continue;
    const nuevo = parche[c];
    if (c === 'starts_at') {
      const antes = new Date(existente.starts_at).getTime();
      const ahora = new Date(String(nuevo)).getTime();
      if (!Number.isFinite(antes) || !Number.isFinite(ahora) || antes !== ahora) {
        cambios.push(NOMBRE_DEL_CAMBIO[c]);
      }
      continue;
    }
    if ((existente[c] ?? null) !== (nuevo ?? null)) cambios.push(NOMBRE_DEL_CAMBIO[c]);
  }
  return cambios;
}

/** Lo que ya hay en la base para este equipo, indexado por acta y CON sus valores. */
async function partidosYaPuestos(
  cliente: Cliente,
  teamId: string,
): Promise<{ ok: true; porActa: Map<string, EventoExistente> } | { ok: false; detalle: string }> {
  const { data, error } = await cliente
    .from('events')
    .select(
      'id, ffcv_match_code, starts_at, title, location_name, location_address, opponent_name, ffcv_round',
    )
    .eq('team_id', teamId)
    .not('ffcv_match_code', 'is', null);
  if (error) return { ok: false, detalle: String(error.message ?? error) };
  const porActa = new Map<string, EventoExistente>();
  for (const f of data ?? []) {
    if (!f.ffcv_match_code) continue;
    porActa.set(f.ffcv_match_code, {
      id: f.id,
      starts_at: f.starts_at,
      title: f.title,
      location_name: f.location_name,
      location_address: f.location_address,
      opponent_name: f.opponent_name,
      ffcv_round: f.ffcv_round,
    });
  }
  return { ok: true, porActa };
}

export type OpcionesAplicar = {
  seccion: SeccionQueEscribe;
  soloPorJugar: boolean;
  /** Quién firma los eventos nuevos (`events.created_by`): quien pulsa. */
  actorProfileId: string;
  /** La dirección de un campo por su nombre. Sin ella, ninguna dirección se toca. */
  direccionDe?: (nombreCampo: string) => string | null;
};

function resumenVacio(equipo: EquipoParaImportar): ResumenSincronizacion {
  return {
    teamId: equipo.teamId,
    nombre: equipo.nombre,
    leidos: 0,
    creados: 0,
    yaEstaban: 0,
    omitidos: [],
    actualizados: [],
    conHoraDeRelleno: 0,
    fallo: null,
    jugadosSinTocar: 0,
  };
}

/**
 * Aplica a UN equipo los partidos que ha leído la fuente. Nunca lanza: el fallo va en
 * el resumen. Nunca borra.
 */
export async function aplicarPartidosFromClient(
  cliente: Cliente,
  equipo: EquipoParaImportar,
  partidos: readonly PartidoFfcv[],
  opciones: OpcionesAplicar,
): Promise<ResumenSincronizacion> {
  const resumen = resumenVacio(equipo);
  resumen.leidos = partidos.length;

  const yaPuestos = await partidosYaPuestos(cliente, equipo.teamId);
  if (!yaPuestos.ok) {
    // Una lectura muda aquí haría creer que no hay nada y duplicaría la temporada.
    resumen.fallo = { motivo: 'api', detalle: `lectura de events: ${yaPuestos.detalle}` };
    return resumen;
  }

  const columnas = COLUMNAS_DE_LA_SECCION[opciones.seccion];

  for (const partido of partidos) {
    if (opciones.soloPorJugar && partido.jugado) {
      resumen.jugadosSinTocar += 1;
      continue;
    }
    if (partido.horaDeRelleno) resumen.conHoraDeRelleno += 1;

    const revision = revisarPartido(equipo.nombre, partido);
    if ('motivo' in revision) {
      resumen.omitidos.push({ acta: partido.acta, motivo: revision.motivo });
      continue;
    }
    const direccion = opciones.direccionDe ? opciones.direccionDe(partido.campo) : null;
    const fila = filaDeEvento(equipo, partido, revision.titulo, opciones.actorProfileId, direccion);

    const existente = yaPuestos.porActa.get(partido.acta);
    if (existente) {
      const parche = parcheDeLaFuente(existente, fila, columnas, partido.horaDeRelleno);
      const cambios = cambiosDelParche(existente, parche);
      if (cambios.length === 0) {
        resumen.yaEstaban += 1;
        continue;
      }
      const { error } = await cliente.from('events').update(parche).eq('id', existente.id);
      if (error) {
        resumen.omitidos.push({ acta: partido.acta, motivo: String(error.message ?? error) });
        continue;
      }
      resumen.actualizados.push({ acta: partido.acta, cambios });
      continue;
    }

    // No existe y esta sección no da de alta: no hay nada que repasar.
    if (!SECCION_DA_DE_ALTA[opciones.seccion]) continue;

    const { error } = await cliente.from('events').insert(fila);
    if (error) {
      if ((error as { code?: string }).code === '23505') {
        // El único de F-2 ha mordido: alguien lo creó entre la lectura y ahora.
        resumen.yaEstaban += 1;
      } else {
        resumen.omitidos.push({ acta: partido.acta, motivo: String(error.message ?? error) });
      }
      continue;
    }
    resumen.creados += 1;
  }
  return resumen;
}

/**
 * UN LOTE de equipos: lee la fuente una vez para todos y aplica equipo a equipo,
 * aislados (decisión 2 de F-4): el fallo de uno no impide los demás.
 */
export async function sincronizarLoteFromClient(
  cliente: Cliente,
  fuente: FuenteFfcv,
  equipos: readonly EquipoParaImportar[],
  opciones: {
    seccion: SeccionQueEscribe;
    alcance: AlcanceLectura;
    actorProfileId: string;
    /**
     * El catálogo de campos de la API (nombre → dirección), descargado una vez por
     * descarga. Sin él no se resuelve ninguna dirección, y por la regla b ninguna se
     * toca: la web del club no lo tiene.
     */
    direcciones?: { mapa: Readonly<Record<string, string>>; cfg: FfcvConfig };
  },
): Promise<ResumenSincronizacion[]> {
  const lecturas = await fuente.leerPartidos(
    equipos.map((e) => ({
      codigoEquipo: e.ffcvTeamCode,
      temporada: e.ffcvSeasonCode,
      competicion: e.ffcvCompetitionCode,
      grupo: e.ffcvGroupCode,
    })),
    opciones.alcance,
  );

  const resumenes: ResumenSincronizacion[] = [];
  for (const equipo of equipos) {
    const lectura = lecturas.get(equipo.ffcvTeamCode);
    if (!lectura || !lectura.ok) {
      const r = resumenVacio(equipo);
      r.fallo = lectura
        ? lectura.fallo
        : {
            motivo: 'api',
            detalle: `la fuente no ha devuelto nada del equipo ${equipo.ffcvTeamCode}`,
          };
      resumenes.push(r);
      continue;
    }
    // El campo propio no está en el catálogo (medido en F-4: sin esto, 15 de los 26
    // partidos del Infantil B se quedaban sin dirección). Si no se resuelve, se sigue:
    // la falta de una dirección no tumba un partido.
    let direccionDe: ((nombreCampo: string) => string | null) | undefined;
    // Solo si la sección escribe direcciones: en `horarios` sería una llamada por equipo
    // a la API para nada.
    const escribeDireccion = COLUMNAS_DE_LA_SECCION[opciones.seccion].includes('location_address');
    if (opciones.direcciones && escribeDireccion) {
      const { direcciones } = await direccionesConCampoPropio(
        equipo.ffcvTeamCode,
        opciones.direcciones.mapa,
        opciones.direcciones.cfg,
      );
      direccionDe = (nombre) => direccionDeMapa(nombre, direcciones);
    }
    resumenes.push(
      await aplicarPartidosFromClient(cliente, equipo, lectura.datos, {
        seccion: opciones.seccion,
        soloPorJugar: SOLO_POR_JUGAR[fuente.id],
        actorProfileId: opciones.actorProfileId,
        direccionDe,
      }),
    );
  }
  return resumenes;
}

// ── EL REGISTRO DE CADA DESCARGA (`ffcv_sync_runs`) ─────────────────────────────────

export type EstadoDeDescarga = 'running' | 'ok' | 'partial' | 'failed';

/**
 * Cuánto puede seguir «en curso» una descarga antes de darla por interrumpida. La manda
 * el navegador lote a lote; si se cierra la pestaña, la fila se queda en `running` para
 * siempre. Treinta minutos son de sobra: la carga más larga, la temporada entera por la
 * API, son quince lotes de unos 35 s.
 */
export const INTERRUMPIDA_TRAS_MS = 30 * 60 * 1000;

/** Lo que la pantalla pinta de la última descarga de una sección. */
export function estadoParaPintar(
  run: { status: EstadoDeDescarga; started_at: string },
  ahoraIso: string,
): EstadoDeDescarga | 'interrumpida' {
  if (run.status !== 'running') return run.status;
  const desde = Date.parse(run.started_at);
  if (!Number.isFinite(desde)) return 'interrumpida';
  return Date.parse(ahoraIso) - desde > INTERRUMPIDA_TRAS_MS ? 'interrumpida' : 'running';
}

/** El estado final de una descarga por cómo le fue a cada equipo. */
export function estadoFinal(
  equiposBien: number,
  equiposMal: number,
): Exclude<EstadoDeDescarga, 'running'> {
  // Ningún equipo contado no es «todo bien»: es que no llegó ningún lote.
  if (equiposBien === 0) return 'failed';
  if (equiposMal === 0) return 'ok';
  return 'partial';
}

/** Lo que un lote suma a los contadores de su fila. */
export function sumaDelLote(resumenes: readonly ResumenSincronizacion[]): {
  teams_ok: number;
  teams_failed: number;
  read_count: number;
  created: number;
  updated: number;
  unchanged: number;
  omitted: number;
} {
  const s = {
    teams_ok: 0,
    teams_failed: 0,
    read_count: 0,
    created: 0,
    updated: 0,
    unchanged: 0,
    omitted: 0,
  };
  for (const r of resumenes) {
    if (r.fallo) s.teams_failed += 1;
    else s.teams_ok += 1;
    s.read_count += r.leidos;
    s.created += r.creados;
    s.updated += r.actualizados.length;
    s.unchanged += r.yaEstaban;
    s.omitted += r.omitidos.length;
  }
  return s;
}

// ── LA PRÓXIMA PROGRAMADA ───────────────────────────────────────────────────────────

/**
 * Las noches de cada sección, de Jose (19-12-2026): el día en que EMPIEZA la noche
 * (0 = domingo). Horarios y campos no tienen frecuencia. Hoy no dispara nada: la pantalla
 * solo la enseña.
 */
export const NOCHE_PROGRAMADA: Record<SeccionFfcv, number | null> = {
  resultados: 0,
  clasificaciones: 0,
  partidos: 1,
  sanciones: 3,
  horarios: null,
  campos: null,
};

/**
 * La próxima noche programada de una sección, en días de Madrid: `desde` es el día en
 * que empieza la noche y `hasta` el siguiente. Si hoy es el día, es esta noche.
 */
export function proximaProgramada(
  seccion: SeccionFfcv,
  ahoraIso: string,
): { desde: string; hasta: string } | null {
  const dia = NOCHE_PROGRAMADA[seccion];
  if (dia === null) return null;
  const z = zonedFields(new Date(ahoraIso), TIMEZONE_OLA1);
  const hoy = Date.UTC(z.year, z.month, z.day);
  const diaHoy = new Date(hoy).getUTCDay();
  const faltan = (dia - diaHoy + 7) % 7;
  const desde = new Date(hoy + faltan * 86_400_000);
  const hasta = new Date(desde.getTime() + 86_400_000);
  return { desde: desde.toISOString().slice(0, 10), hasta: hasta.toISOString().slice(0, 10) };
}

// ── LA WEB DEL CLUB ─────────────────────────────────────────────────────────────────

/**
 * Lo que se guarda como web del club: solo el ORIGEN, en https. Es lo que exige el CHECK
 * de `ffcv_club_sources.web_base_url`; aquí se normaliza antes para que un pegado con
 * ruta o barra final («https://www.udfonteta.es/partidos/») se guarde bien en vez de
 * rebotar contra la base.
 */
export function normalizarWebDelClub(texto: string): string | null {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (!/^[A-Za-z0-9.-]+$/.test(url.hostname)) return null;
  return url.origin;
}
