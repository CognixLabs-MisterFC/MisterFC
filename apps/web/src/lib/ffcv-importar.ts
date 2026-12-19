/**
 * EL PORTAL FEDERADO de /platform — lado servidor. Sustituye al botón de Calendario
 * (decisión de Jose, 19-12-2026: «el botón de Calendario sale»).
 *
 * ── TRES VIAJES, Y EL NAVEGADOR MANDA ───────────────────────────────────────────────
 * Cada botón de sección hace:
 *   1. `iniciar`: abre la fila de `ffcv_sync_runs` y devuelve los equipos en LOTES;
 *   2. `lote`, uno por lote: lee la fuente y escribe los eventos de esos equipos;
 *   3. `terminar`: cierra la fila con su estado.
 * Por la API cada equipo son ~29 llamadas a la FFCV y la FFCV corta a 60 por minuto
 * (#769): los quince no caben en una invocación de Vercel (300 s), así que va un equipo
 * por lote. La web del club es UNA página para todos, así que va un solo lote.
 * Si se cierra la pestaña a mitad, la fila se queda `running` y la pantalla la pinta
 * como interrumpida pasado `INTERRUMPIDA_TRAS_MS`. Repetir es seguro: el acta es la clave.
 *
 * ── LA PUERTA ───────────────────────────────────────────────────────────────────────
 * SOLO SUPERADMIN (decisión de producto del 14-10-2026). La regla vive en
 * `permisoImportarFfcv`, en core, donde NO recibe el rol: ver su cabecera. Esta puerta
 * es lo único que impide LANZAR una descarga; `check:ffcv-superadmin` falla en CI si
 * este fichero deja de preguntar `is_superadmin()` o vuelve a mirar el rol.
 *
 * Detrás hay otros dos cierres, que cubren otra cosa:
 *   · la RLS: todo va con el cliente del USUARIO, nunca service-role. En `events` decide
 *     `user_can_manage_event`; en `ffcv_sync_runs` y `ffcv_club_sources`, `is_superadmin()`;
 *   · el trigger `events_guard_ffcv_code` exige superadmin para poner el acta.
 *
 * ── POR QUÉ NO `resolveUserFromRequest` ─────────────────────────────────────────────
 * Su camino de cookie pasa por `loadShellContext`, que devuelve null si no hay club
 * activo — y el superadmin en /platform no lo tiene. El club llega en el cuerpo (el que
 * se ha elegido en la pantalla) y se comprueba que existe.
 *
 * Los eventos los firma QUIEN PULSA (`created_by = su profile`).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  SECCIONES_FFCV,
  activeSeasonLabel,
  createSupabaseServerClient,
  crearFuente,
  estadoFinal,
  getCurrentUserFromClient,
  leerEquiposDelClubFromClient,
  permisoImportarFfcv,
  prepararImportacionFromClient,
  seccionEjecutable,
  sincronizarLoteFromClient,
  sumaDelLote,
  COLUMNAS_DE_LA_SECCION,
  type Database,
  type EquipoParaImportar,
  type FfcvConfig,
  type FuenteFfcv,
  type FuenteFfcvId,
  type ResumenSincronizacion,
  type SeccionFfcv,
} from '@misterfc/core';
import { createCookieAdapter } from '@/lib/supabase-cookies';

/**
 * El tiempo que se le da a un viaje antes de rendirse, por debajo del `maxDuration` de
 * 300 s de las rutas. Una invocación que Vercel mata no devuelve nada —ni qué equipo
 * falló, ni por qué—; rendirse a tiempo devuelve un fallo con nombre.
 */
const MARGEN_MS = 250_000;

/** Un lote no puede pedir más equipos que los de un club. */
const EQUIPOS_POR_LOTE_MAX = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ErrorFfcv =
  | 'unauthorized'
  | 'forbidden'
  | 'invalid'
  | 'not_found'
  | 'no_active_season'
  | 'sin_fuente'
  | 'no_cubierta'
  | 'sin_equipos'
  | 'cerrada'
  | 'fuente_cambiada'
  | 'registro'
  | 'ffcv';

type Fallo = { ok: false; error: ErrorFfcv; detalle?: string };

type Contexto = {
  /** El cliente del USUARIO, RLS-scoped. Nunca admin. */
  supabase: SupabaseClient<Database>;
  clubId: string;
  season: string;
  actorProfileId: string;
  fuente: FuenteFfcv;
  /** La config de la API para este viaje: también resuelve el catálogo de campos. */
  apiCfg: FfcvConfig;
};

/** Identidad + puerta + club elegido + temporada activa + la fuente del club. */
async function contextoFfcv(clubId: unknown): Promise<{ ok: true; ctx: Contexto } | Fallo> {
  const supabase = createSupabaseServerClient(await createCookieAdapter());
  const user = await getCurrentUserFromClient(supabase);

  // `is_superadmin()` solo se pregunta si hay sesión.
  let esSuperadmin = false;
  if (user) {
    const { data } = await supabase.rpc('is_superadmin');
    esSuperadmin = data === true;
  }

  // El club elegido existe (y se puede leer). Solo se busca si el id tiene forma de id.
  let hayClub = false;
  if (user && typeof clubId === 'string' && UUID.test(clubId)) {
    const { data } = await supabase.from('clubs').select('id').eq('id', clubId).maybeSingle();
    hayClub = data !== null;
  }

  const permiso = permisoImportarFfcv({
    haySesion: user !== null,
    hayClubActivo: hayClub,
    esSuperadmin,
  });
  if (!permiso.puede) {
    if (permiso.motivo === 'sin_sesion') return { ok: false, error: 'unauthorized' };
    if (permiso.motivo === 'sin_club_activo') return { ok: false, error: 'not_found' };
    return { ok: false, error: 'forbidden' };
  }
  // Lo que el permiso ya garantizó; el `if` es para el compilador.
  if (!user || typeof clubId !== 'string') return { ok: false, error: 'forbidden' };

  // La temporada sale de `seasons` con `status='active'`, NO del reloj (Rework C5).
  const { data: temporadas, error: errorTemporadas } = await supabase
    .from('seasons')
    .select('label, status')
    .eq('club_id', clubId);
  if (errorTemporadas) return { ok: false, error: 'no_active_season' };
  const season = activeSeasonLabel(temporadas ?? []);
  if (!season) return { ok: false, error: 'no_active_season' };

  const { data: config, error: errorConfig } = await supabase
    .from('ffcv_club_sources')
    .select('source, web_base_url')
    .eq('club_id', clubId)
    .maybeSingle();
  if (errorConfig) return { ok: false, error: 'ffcv', detalle: errorConfig.message };
  if (!config) return { ok: false, error: 'sin_fuente' };

  const apiCfg: FfcvConfig = { vencimientoMs: Date.now() + MARGEN_MS };
  const creada = crearFuente(config.source as FuenteFfcvId, {
    webClub: config.web_base_url ? { base: config.web_base_url } : undefined,
    api: apiCfg,
  });
  if (!creada.ok) return { ok: false, error: 'sin_fuente' };

  return {
    ok: true,
    ctx: { supabase, clubId, season, actorProfileId: user.id, fuente: creada.fuente, apiCfg },
  };
}

type EquipoListado = { teamId: string; nombre: string };

export type Inicio = {
  runId: string;
  /** Los equipos agrupados en los viajes que hará el navegador. */
  lotes: EquipoListado[][];
  /** Equipos del club que no se pueden descargar (sin vincular o sin ubicar). */
  saltados: EquipoListado[];
  /** El catálogo de campos de la API, que viaja una vez y vuelve en cada lote. */
  direcciones: Record<string, string> | null;
};

/** Viaje 1: abre la descarga. */
export async function iniciarDescarga(cuerpo: {
  clubId: unknown;
  seccion: unknown;
  alcance: unknown;
}): Promise<{ ok: true; inicio: Inicio } | Fallo> {
  const c = await contextoFfcv(cuerpo.clubId);
  if (!c.ok) return c;
  const { ctx } = c;

  const seccion = cuerpo.seccion;
  if (typeof seccion !== 'string' || !(SECCIONES_FFCV as readonly string[]).includes(seccion)) {
    return { ok: false, error: 'invalid' };
  }
  // Apagar el botón no es una puerta: se vuelve a preguntar aquí.
  if (!seccionEjecutable(ctx.fuente, seccion as SeccionFfcv)) {
    return { ok: false, error: 'no_cubierta' };
  }
  const escribe = seccion as 'partidos' | 'horarios' | 'campos';
  // La carga de la temporada entera es solo de partidos (decisión de Jose, 19-12-2026).
  const alcance = cuerpo.alcance;
  if (alcance !== 'pendientes' && !(alcance === 'temporada' && escribe === 'partidos')) {
    return { ok: false, error: 'invalid' };
  }

  // Por la API, si la sección escribe direcciones, el catálogo se baja UNA vez aquí.
  const conCatalogo =
    ctx.fuente.id === 'api_ffcv' && COLUMNAS_DE_LA_SECCION[escribe].includes('location_address');
  let importables: EquipoParaImportar[];
  let saltados: EquipoListado[];
  let direcciones: Record<string, string> | null = null;
  if (conCatalogo) {
    const r = await prepararImportacionFromClient(
      ctx.supabase,
      { clubId: ctx.clubId, season: ctx.season },
      ctx.apiCfg,
    );
    if (!r.ok) return { ok: false, error: 'ffcv', detalle: r.detalle };
    importables = r.datos.importables;
    saltados = [...r.datos.sinUbicacion, ...r.datos.sinVincular];
    direcciones = r.datos.direcciones;
  } else {
    const r = await leerEquiposDelClubFromClient(ctx.supabase, {
      clubId: ctx.clubId,
      season: ctx.season,
    });
    if (!r.ok) return { ok: false, error: 'ffcv', detalle: r.detalle };
    importables = r.datos.importables;
    saltados = [...r.datos.sinUbicacion, ...r.datos.sinVincular];
  }
  if (importables.length === 0) return { ok: false, error: 'sin_equipos' };

  const { data: run, error } = await ctx.supabase
    .from('ffcv_sync_runs')
    .insert({
      club_id: ctx.clubId,
      section: escribe,
      source: ctx.fuente.id,
      scope: alcance,
      triggered_by: ctx.actorProfileId,
    })
    .select('id')
    .single();
  if (error || !run) return { ok: false, error: 'registro', detalle: error?.message };

  const listados = importables.map((e) => ({ teamId: e.teamId, nombre: e.nombre }));
  const lotes = ctx.fuente.id === 'web_club' ? [listados] : listados.map((e) => [e]);
  return {
    ok: true,
    inicio: {
      runId: run.id,
      lotes,
      saltados: saltados.map((e) => ({ teamId: e.teamId, nombre: e.nombre })),
      direcciones,
    },
  };
}

/** La fila de la descarga, leída de la base: de ella salen club, sección y alcance. */
async function leerDescarga(runId: unknown) {
  if (typeof runId !== 'string' || !UUID.test(runId)) return null;
  const supabase = createSupabaseServerClient(await createCookieAdapter());
  const { data } = await supabase.from('ffcv_sync_runs').select('*').eq('id', runId).maybeSingle();
  return data;
}

/**
 * Viajes 2..n: UN lote de equipos.
 *
 * Club, sección, fuente y alcance NO llegan del navegador: salen de la fila de la
 * descarga. Y los `teamIds` no construyen nada: se vuelven a leer los equipos del club y
 * se buscan entre los descargables, así que un id ajeno no escribe nada.
 */
export async function descargarLote(cuerpo: {
  runId: unknown;
  teamIds: unknown;
  direcciones: unknown;
}): Promise<{ ok: true; resumenes: ResumenSincronizacion[]; registro: boolean } | Fallo> {
  const run = await leerDescarga(cuerpo.runId);
  // Sin la fila no hay club contra el que pasar la puerta; un no-superadmin tampoco la
  // ve (RLS), así que para él esto es lo mismo que no existir.
  if (!run) return { ok: false, error: 'not_found' };

  const c = await contextoFfcv(run.club_id);
  if (!c.ok) return c;
  const { ctx } = c;

  if (run.status !== 'running') return { ok: false, error: 'cerrada' };
  if (run.source !== ctx.fuente.id) return { ok: false, error: 'fuente_cambiada' };
  if (!seccionEjecutable(ctx.fuente, run.section as SeccionFfcv)) {
    return { ok: false, error: 'no_cubierta' };
  }

  const ids = cuerpo.teamIds;
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > EQUIPOS_POR_LOTE_MAX ||
    !ids.every((x) => typeof x === 'string')
  ) {
    return { ok: false, error: 'invalid' };
  }
  const mapa = mapaValido(cuerpo.direcciones);
  if (mapa === undefined) return { ok: false, error: 'invalid' };

  const equipos = await leerEquiposDelClubFromClient(ctx.supabase, {
    clubId: ctx.clubId,
    season: ctx.season,
  });
  if (!equipos.ok) return { ok: false, error: 'ffcv', detalle: equipos.detalle };
  const delLote = equipos.datos.importables.filter((e) => ids.includes(e.teamId));
  if (delLote.length !== ids.length) return { ok: false, error: 'not_found' };

  const resumenes = await sincronizarLoteFromClient(ctx.supabase, ctx.fuente, delLote, {
    seccion: run.section as 'partidos' | 'horarios' | 'campos',
    alcance:
      run.scope === 'temporada'
        ? { tipo: 'temporada' }
        : { tipo: 'pendientes', ahoraIso: new Date().toISOString() },
    actorProfileId: ctx.actorProfileId,
    direcciones:
      mapa !== null && ctx.fuente.id === 'api_ffcv' ? { mapa, cfg: ctx.apiCfg } : undefined,
  });

  // Los contadores se suman en la fila. En serie: el navegador manda un lote tras otro.
  // Nacen NULL (la columna no tiene default): NULL es «aún no ha sumado nada».
  const suma = sumaDelLote(resumenes);
  const primerFallo = resumenes.find((r) => r.fallo)?.fallo;
  const { error } = await ctx.supabase
    .from('ffcv_sync_runs')
    .update({
      teams_ok: (run.teams_ok ?? 0) + suma.teams_ok,
      teams_failed: (run.teams_failed ?? 0) + suma.teams_failed,
      read_count: (run.read_count ?? 0) + suma.read_count,
      created: (run.created ?? 0) + suma.created,
      updated: (run.updated ?? 0) + suma.updated,
      unchanged: (run.unchanged ?? 0) + suma.unchanged,
      omitted: (run.omitted ?? 0) + suma.omitted,
      error: run.error ?? (primerFallo ? JSON.stringify(primerFallo).slice(0, 500) : null),
    })
    .eq('id', run.id);
  // Los eventos ya están escritos: un registro que falla NO convierte el lote en roto,
  // pero viaja para que la pantalla lo diga en vez de callarlo.
  return { ok: true, resumenes, registro: !error };
}

/**
 * Último viaje: cierra la descarga. `sinRespuesta` son los equipos cuyos lotes no
 * llegaron a contestar (la red, o Vercel matando la invocación): esos no han sumado nada
 * en la fila y sin esto la descarga saldría «ok» con equipos sin hacer.
 */
export async function terminarDescarga(cuerpo: {
  runId: unknown;
  sinRespuesta: unknown;
}): Promise<{ ok: true } | Fallo> {
  const run = await leerDescarga(cuerpo.runId);
  if (!run) return { ok: false, error: 'not_found' };
  const c = await contextoFfcv(run.club_id);
  if (!c.ok) return c;
  if (run.status !== 'running') return { ok: true };

  const sinRespuesta = cuerpo.sinRespuesta;
  if (typeof sinRespuesta !== 'number' || !Number.isInteger(sinRespuesta) || sinRespuesta < 0) {
    return { ok: false, error: 'invalid' };
  }
  const fallidos = (run.teams_failed ?? 0) + sinRespuesta;
  const { error } = await c.ctx.supabase
    .from('ffcv_sync_runs')
    .update({
      status: estadoFinal(run.teams_ok ?? 0, fallidos),
      finished_at: new Date().toISOString(),
      teams_failed: fallidos,
      error:
        run.error ??
        (sinRespuesta > 0 ? `${sinRespuesta} equipos sin respuesta del servidor` : null),
    })
    .eq('id', run.id);
  if (error) return { ok: false, error: 'registro', detalle: error.message };
  return { ok: true };
}

/**
 * El catálogo que devuelve el navegador: null si no viene, el mapa si es string→string,
 * y `undefined` si viene con otra forma (se rechaza).
 */
function mapaValido(valor: unknown): Record<string, string> | null | undefined {
  if (valor === null || valor === undefined) return null;
  if (typeof valor !== 'object' || Array.isArray(valor)) return undefined;
  const salida: Record<string, string> = {};
  for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
    if (typeof v !== 'string') return undefined;
    salida[k] = v;
  }
  return salida;
}

/** El status HTTP de cada error, igual en las tres rutas. */
export function statusDeError(error: ErrorFfcv): number {
  switch (error) {
    case 'unauthorized':
      return 401;
    case 'forbidden':
      return 403;
    case 'not_found':
      return 404;
    case 'invalid':
      return 400;
    case 'no_active_season':
    case 'sin_fuente':
    case 'no_cubierta':
    case 'sin_equipos':
    case 'cerrada':
    case 'fuente_cambiada':
      return 409;
    case 'registro':
    case 'ffcv':
      return 502;
  }
}
