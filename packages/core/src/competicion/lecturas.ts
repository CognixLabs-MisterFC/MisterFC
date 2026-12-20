import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/types';
import {
  claveDeGrupo,
  filaDelIndice,
  vistaDelEquipo,
  type EquipoDeCompeticion,
  type FilaDeClasificacion,
  type FilaDelIndice,
  type PartidoDeGrupo,
  type SancionDeGrupo,
  type VistaDelEquipo,
} from './vista';

/**
 * COMPETICIÓN — las lecturas de las pantallas. Todo LECTURA; la RLS es la puerta
 * (`user_can_read_ffcv_group`: cualquier miembro o seguidor de un club con un equipo en
 * el grupo). Aquí no se filtra por rol.
 *
 * Un error de lectura se devuelve como error (`ok: false`), nunca como lista vacía: una
 * clasificación vacía en pantalla diría «no hay datos» cuando lo que pasa es que la
 * lectura falló.
 */
type Cliente = SupabaseClient<Database>;

export type LecturaDeCompeticion<T> =
  | { ok: true; datos: T }
  | { ok: false; motivo: 'lectura'; detalle: string }
  | { ok: false; motivo: 'no_encontrado' };

/** El tope de filas por respuesta de PostgREST (`max_rows` en supabase/config.toml). */
export const COMPETICION_FILAS_POR_PAGINA = 1000;

const COLUMNAS_EQUIPO =
  'id, name, ffcv_team_code, ffcv_season_code, ffcv_competition_code, ffcv_group_code';
const COLUMNAS_PARTIDO =
  'id, group_id, acta_code, round, match_date, kickoff_time, home_team_code, home_team_name, away_team_code, away_team_name, home_goals, away_goals, status';
const COLUMNAS_CLASIFICACION =
  'group_id, position, team_code, team_name, played, won, drawn, lost, goals_for, goals_against, points';
const COLUMNAS_SANCION =
  'id, team_code, person_kind, person_name, sanctioned_on, matches_banned, reason, round';

type FilaEquipo = {
  id: string;
  name: string;
  ffcv_team_code: string | null;
  ffcv_season_code: string | null;
  ffcv_competition_code: string | null;
  ffcv_group_code: string | null;
};

type ErrorDeLectura = { message: string } | null;
type Respuesta<T> = { data: T[] | null; error: ErrorDeLectura };

function equipoDeCompeticion(t: FilaEquipo): EquipoDeCompeticion {
  const ubicacion =
    t.ffcv_season_code && t.ffcv_competition_code && t.ffcv_group_code
      ? {
          seasonCode: t.ffcv_season_code,
          competitionCode: t.ffcv_competition_code,
          groupCode: t.ffcv_group_code,
        }
      : null;
  return { teamId: t.id, nombre: t.name, codigo: t.ffcv_team_code, ubicacion };
}

/**
 * Lee TODAS las filas, página a página. `pagina` tiene que ordenar por una clave única,
 * o las páginas se solapan. Para en la primera página incompleta.
 */
async function leerTodo<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<Respuesta<T>>,
): Promise<{ ok: true; filas: T[] } | { ok: false; detalle: string }> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += COMPETICION_FILAS_POR_PAGINA) {
    const { data, error } = await pagina(desde, desde + COMPETICION_FILAS_POR_PAGINA - 1);
    if (error) return { ok: false, detalle: error.message };
    const lote = data ?? [];
    filas.push(...lote);
    if (lote.length < COMPETICION_FILAS_POR_PAGINA) return { ok: true, filas };
  }
}

const fallo = (detalle: string) => ({ ok: false as const, motivo: 'lectura' as const, detalle });

/**
 * El índice: todos los equipos del club en la temporada `season`, con su posición, sus
 * puntos y su último resultado. Los equipos sin vincular también salen (estado
 * `sin_vincular`), ordenados por nombre como el resto.
 */
export async function leerIndiceDeCompeticionFromClient(
  cliente: Cliente,
  params: { clubId: string; season: string },
): Promise<LecturaDeCompeticion<FilaDelIndice[]>> {
  const equiposR = await cliente
    .from('teams')
    .select(COLUMNAS_EQUIPO)
    .eq('club_id', params.clubId)
    .eq('season', params.season)
    .order('name');
  if (equiposR.error) return fallo(equiposR.error.message);
  const equipos = (equiposR.data ?? []).map(equipoDeCompeticion);

  const ubicados = equipos.filter(
    (
      e,
    ): e is EquipoDeCompeticion & {
      codigo: string;
      ubicacion: NonNullable<EquipoDeCompeticion['ubicacion']>;
    } => e.codigo !== null && e.ubicacion !== null,
  );
  if (ubicados.length === 0) return { ok: true, datos: equipos.map((e) => filaDelIndice(e, null)) };

  const gruposR = await cliente
    .from('ffcv_groups')
    .select('id, season_code, competition_code, group_code')
    .in('season_code', unicos(ubicados.map((e) => e.ubicacion.seasonCode)))
    .in('group_code', unicos(ubicados.map((e) => e.ubicacion.groupCode)));
  if (gruposR.error) return fallo(gruposR.error.message);
  const idPorClave = new Map<string, string>();
  for (const g of gruposR.data ?? []) {
    idPorClave.set(
      claveDeGrupo({
        seasonCode: g.season_code,
        competitionCode: g.competition_code,
        groupCode: g.group_code,
      }),
      g.id,
    );
  }
  const ids = unicos(
    ubicados.flatMap((e) => {
      const id = idPorClave.get(claveDeGrupo(e.ubicacion));
      return id ? [id] : [];
    }),
  );
  if (ids.length === 0) return { ok: true, datos: equipos.map((e) => filaDelIndice(e, null)) };

  const clasificacionR = await leerTodo<FilaDeClasificacion & { group_id: string }>((d, h) =>
    cliente
      .from('ffcv_group_standings')
      .select(COLUMNAS_CLASIFICACION)
      .in('group_id', ids)
      .order('group_id')
      .order('position')
      .range(d, h),
  );
  if (!clasificacionR.ok) return fallo(clasificacionR.detalle);

  // Solo los jugados de NUESTROS equipos: es lo único que el índice enseña (el último
  // resultado). Los códigos son solo dígitos (CHECK en `teams`), así que van tal cual.
  const codigos = unicos(ubicados.map((e) => e.codigo)).join(',');
  const partidosR = await leerTodo<PartidoDeGrupo & { group_id: string }>((d, h) =>
    cliente
      .from('ffcv_group_matches')
      .select(COLUMNAS_PARTIDO)
      .in('group_id', ids)
      .eq('status', 'jugado')
      .or(`home_team_code.in.(${codigos}),away_team_code.in.(${codigos})`)
      .order('id')
      .range(d, h),
  );
  if (!partidosR.ok) return fallo(partidosR.detalle);

  const datos = equipos.map((e) => {
    const id = e.ubicacion ? idPorClave.get(claveDeGrupo(e.ubicacion)) : undefined;
    if (id === undefined) return filaDelIndice(e, null);
    return filaDelIndice(e, {
      clasificacion: clasificacionR.filas.filter((f) => f.group_id === id),
      partidos: partidosR.filas.filter((p) => p.group_id === id),
    });
  });
  return { ok: true, datos };
}

/**
 * La pantalla de un equipo del club: su grupo entero (clasificación y todos los
 * partidos) y las sanciones de SU código en ese grupo. `no_encontrado` si el equipo no
 * existe, no es del club o la RLS no lo deja ver.
 */
export async function leerVistaDeEquipoFromClient(
  cliente: Cliente,
  params: { clubId: string; teamId: string },
): Promise<LecturaDeCompeticion<VistaDelEquipo>> {
  const equipoR = await cliente
    .from('teams')
    .select(COLUMNAS_EQUIPO)
    .eq('id', params.teamId)
    .eq('club_id', params.clubId)
    .maybeSingle();
  if (equipoR.error) return fallo(equipoR.error.message);
  if (!equipoR.data) return { ok: false, motivo: 'no_encontrado' };
  const equipo = equipoDeCompeticion(equipoR.data);
  const { codigo, ubicacion } = equipo;
  if (codigo === null || ubicacion === null) {
    return { ok: true, datos: vistaDelEquipo(equipo, null) };
  }

  const grupoR = await cliente
    .from('ffcv_groups')
    .select('id')
    .eq('season_code', ubicacion.seasonCode)
    .eq('competition_code', ubicacion.competitionCode)
    .eq('group_code', ubicacion.groupCode)
    .maybeSingle();
  if (grupoR.error) return fallo(grupoR.error.message);
  if (!grupoR.data) return { ok: true, datos: vistaDelEquipo(equipo, null) };
  const grupoId = grupoR.data.id;

  const [clasificacionR, partidosR, sancionesR] = await Promise.all([
    leerTodo<FilaDeClasificacion>((d, h) =>
      cliente
        .from('ffcv_group_standings')
        .select(COLUMNAS_CLASIFICACION)
        .eq('group_id', grupoId)
        .order('position')
        .range(d, h),
    ),
    leerTodo<PartidoDeGrupo>((d, h) =>
      cliente
        .from('ffcv_group_matches')
        .select(COLUMNAS_PARTIDO)
        .eq('group_id', grupoId)
        .order('id')
        .range(d, h),
    ),
    leerTodo<SancionDeGrupo>((d, h) =>
      cliente
        .from('ffcv_group_sanctions')
        .select(COLUMNAS_SANCION)
        .eq('group_id', grupoId)
        .eq('team_code', codigo)
        .order('id')
        .range(d, h),
    ),
  ]);
  if (!clasificacionR.ok) return fallo(clasificacionR.detalle);
  if (!partidosR.ok) return fallo(partidosR.detalle);
  if (!sancionesR.ok) return fallo(sancionesR.detalle);

  return {
    ok: true,
    datos: vistaDelEquipo(equipo, {
      clasificacion: clasificacionR.filas,
      partidos: partidosR.filas,
      sanciones: sancionesR.filas,
    }),
  };
}

function unicos(xs: readonly string[]): string[] {
  return [...new Set(xs)];
}
