/**
 * Lectura de las cuadrículas de un equipo (asistencia y minutos) para un rango de
 * fechas. SOLO LECTURA; el cálculo vive en `team-grids.ts`.
 *
 * Quién ve qué (decisión del bloque de informes, parte D): entrenadores y dirección
 * ven el equipo entero; una cuenta de jugador o de familia, solo la fila de sus
 * jugadores. Se reutiliza el scope de asistencia:
 *  - `all` (admin/dirección) → equipo entero.
 *  - `restricted` (entrenadores, coordinador) → equipo entero si es uno de los suyos;
 *    si no, nada.
 *  - `player` (cuenta de jugador/familia) → solo sus jugadores, y las CONSULTAS
 *    piden solo esos ids: no se lee lo ajeno para luego esconderlo.
 *  - `none` → nada.
 *
 * El rango son fechas civiles de Madrid, las dos inclusive. Nunca entra lo que aún
 * no ha pasado (`nowMs`), salvo en minutos: un partido cerrado es un partido jugado
 * (`minutesRangeBounds`).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/types';
import type { Role } from '../auth/current-user';
import type { AttendanceCode } from '../schemas/attendance';
import { resolveAttendanceScopeFromClient } from '../attendance/scope';
import { getActiveSeasonLabelFromClient } from '../season/active-season';
import { MANAGEABLE_MATCH_TYPES } from '../events/types';
import { callupEventIdFor } from '../events/aggregation';
import { fromZonedFields } from '../events/tz';
import {
  buildAttendanceGrid,
  buildMinutesGrid,
  isValidReportRange,
  madridDateOf,
  type AttendanceGrid,
  type GridMembership,
  type GridPlayer,
  type MinutesGrid,
  type ReportRange,
} from './team-grids';

type DbClient = SupabaseClient<Database>;

export type TeamGridParams = {
  clubId: string;
  role: Role;
  userId: string | null;
  teamId: string;
  range: ReportRange;
  nowMs?: number;
};

export type TeamGridHeader = {
  id: string;
  name: string;
  season: string;
};

/** Jugadores a los que se recorta (null = equipo entero). */
type Access = { onlyPlayerIds: string[] | null };

/** Instantes [desde, hasta) del rango civil en Madrid; `hasta` no pasa de ahora. */
export function reportRangeBounds(
  range: ReportRange,
  nowMs: number,
): { fromIso: string; toIso: string } {
  const [fy, fm, fd] = range.from.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = range.to.split('-').map(Number) as [number, number, number];
  const from = fromZonedFields(fy, fm - 1, fd, 0, 0, 'Europe/Madrid');
  const dayAfterTo = fromZonedFields(ty, tm - 1, td + 1, 0, 0, 'Europe/Madrid');
  const to = Math.min(dayAfterTo.getTime(), nowMs);
  return { fromIso: from.toISOString(), toIso: new Date(to).toISOString() };
}

/**
 * Límites de los partidos del informe de minutos. Solo entran partidos CERRADOS, y
 * un partido cerrado es un partido jugado aunque su fecha sea posterior (decisión de
 * Jose, 18-12-2026: se juega antes de la fecha programada). Si el rango llega hasta
 * hoy, no hay límite superior (`toIso` null); si termina antes de hoy, se respeta
 * su fin.
 */
export function minutesRangeBounds(
  range: ReportRange,
  nowMs: number,
): { fromIso: string; toIso: string | null } {
  const { fromIso, toIso } = reportRangeBounds(range, Number.POSITIVE_INFINITY);
  const today = madridDateOf(new Date(nowMs).toISOString());
  return { fromIso, toIso: range.to >= today ? null : toIso };
}

async function resolveAccess(supabase: DbClient, params: TeamGridParams): Promise<Access | null> {
  const scope = await resolveAttendanceScopeFromClient(supabase, {
    clubId: params.clubId,
    role: params.role,
    userId: params.userId,
  });
  switch (scope.kind) {
    case 'all':
      return { onlyPlayerIds: null };
    case 'restricted':
      return scope.teamIds.includes(params.teamId) ? { onlyPlayerIds: null } : null;
    case 'player':
      return scope.playerIds.length > 0 ? { onlyPlayerIds: scope.playerIds } : null;
    case 'none':
      return null;
  }
}

async function loadTeam(
  supabase: DbClient,
  clubId: string,
  teamId: string,
): Promise<TeamGridHeader | null> {
  const { data } = await supabase
    .from('teams')
    .select('id, name, season')
    .eq('id', teamId)
    .eq('club_id', clubId)
    .maybeSingle();
  return data ? { id: data.id, name: data.name, season: data.season } : null;
}

/**
 * Nombre y temporada de un equipo del club, para saber de qué temporada es antes de
 * pedir su cuadrícula. NO decide si se ve: eso lo hace la cuadrícula (null → 404).
 */
export async function getTeamGridHeaderFromClient(
  supabase: DbClient,
  params: { clubId: string; teamId: string },
): Promise<TeamGridHeader | null> {
  return loadTeam(supabase, params.clubId, params.teamId);
}

/** Plantilla que pasó por el equipo en algún momento del rango. */
async function loadRoster(
  supabase: DbClient,
  teamId: string,
  range: ReportRange,
  access: Access,
): Promise<{ players: GridPlayer[]; memberships: GridMembership[] }> {
  let q = supabase
    .from('team_members')
    .select('player_id, joined_at, left_at, dorsal_in_team, players!inner(first_name, last_name)')
    .eq('team_id', teamId)
    .lte('joined_at', range.to)
    .or(`left_at.is.null,left_at.gte.${range.from}`);
  if (access.onlyPlayerIds) q = q.in('player_id', access.onlyPlayerIds);
  const { data } = await q;

  type Row = {
    player_id: string;
    joined_at: string;
    left_at: string | null;
    dorsal_in_team: number | null;
    players: { first_name: string; last_name: string | null };
  };
  const rows = (data ?? []) as unknown as Row[];
  // Si volvió al equipo hay dos filas: nombre y dorsal, de la más reciente.
  const latest = new Map<string, Row>();
  for (const r of rows) {
    const prev = latest.get(r.player_id);
    if (!prev || r.joined_at > prev.joined_at) latest.set(r.player_id, r);
  }
  const players = new Map<string, GridPlayer>(
    [...latest.values()].map((r) => [
      r.player_id,
      {
        playerId: r.player_id,
        firstName: r.players.first_name,
        lastName: r.players.last_name,
        dorsal: r.dorsal_in_team,
      },
    ]),
  );
  return {
    players: [...players.values()],
    memberships: rows.map((r) => ({
      player_id: r.player_id,
      joined_at: r.joined_at,
      left_at: r.left_at,
    })),
  };
}

export async function getTeamAttendanceGridFromClient(
  supabase: DbClient,
  params: TeamGridParams,
): Promise<{ team: TeamGridHeader; grid: AttendanceGrid } | null> {
  if (!isValidReportRange(params.range)) return null;
  const access = await resolveAccess(supabase, params);
  if (!access) return null;
  const team = await loadTeam(supabase, params.clubId, params.teamId);
  if (!team) return null;

  const { fromIso, toIso } = reportRangeBounds(params.range, params.nowMs ?? Date.now());
  const [roster, trainingsRes] = await Promise.all([
    loadRoster(supabase, params.teamId, params.range, access),
    supabase
      .from('events')
      .select('id, starts_at, title')
      .eq('team_id', params.teamId)
      .eq('type', 'training')
      .is('cancelled_at', null)
      .or('approval_status.is.null,approval_status.eq.approved')
      .gte('starts_at', fromIso)
      .lt('starts_at', toIso)
      .order('starts_at', { ascending: true }),
  ]);
  const trainings = trainingsRes.data ?? [];

  let marks: { event_id: string; player_id: string; code: AttendanceCode }[] = [];
  if (trainings.length > 0 && roster.players.length > 0) {
    // Ni `notes` ni nada más: el código solo sirve para decidir «fue / no fue».
    let q = supabase
      .from('training_attendance')
      .select('event_id, player_id, code')
      .in(
        'event_id',
        trainings.map((t) => t.id),
      );
    if (access.onlyPlayerIds) q = q.in('player_id', access.onlyPlayerIds);
    const { data } = await q;
    marks = (data ?? []) as { event_id: string; player_id: string; code: AttendanceCode }[];
  }

  return {
    team,
    grid: buildAttendanceGrid({
      trainings,
      players: roster.players,
      memberships: roster.memberships,
      marks,
    }),
  };
}

export async function getTeamMinutesGridFromClient(
  supabase: DbClient,
  params: TeamGridParams,
): Promise<{ team: TeamGridHeader; grid: MinutesGrid } | null> {
  if (!isValidReportRange(params.range)) return null;
  const access = await resolveAccess(supabase, params);
  if (!access) return null;
  const team = await loadTeam(supabase, params.clubId, params.teamId);
  if (!team) return null;

  const { fromIso, toIso } = minutesRangeBounds(params.range, params.nowMs ?? Date.now());
  let eventsQ = supabase
    .from('events')
    .select('id, type, starts_at, title, opponent_name, tournament_id')
    .eq('team_id', params.teamId)
    .in('type', MANAGEABLE_MATCH_TYPES)
    .gte('starts_at', fromIso);
  if (toIso) eventsQ = eventsQ.lt('starts_at', toIso);
  const [roster, eventsRes] = await Promise.all([
    loadRoster(supabase, params.teamId, params.range, access),
    eventsQ.order('starts_at', { ascending: true }),
  ]);
  const candidates = eventsRes.data ?? [];

  let matches: typeof candidates = [];
  if (candidates.length > 0) {
    const headerCandidates = candidates
      .filter((e) => e.type === 'tournament' && e.tournament_id == null)
      .map((e) => e.id);
    const [closedRes, childrenRes] = await Promise.all([
      supabase
        .from('match_state')
        .select('event_id')
        .in(
          'event_id',
          candidates.map((e) => e.id),
        )
        .eq('status', 'closed'),
      headerCandidates.length > 0
        ? supabase.from('events').select('tournament_id').in('tournament_id', headerCandidates)
        : Promise.resolve({ data: [] as { tournament_id: string | null }[] }),
    ]);
    const closed = new Set((closedRes.data ?? []).map((r) => r.event_id));
    // Una cabecera de torneo con partidos no se juega: los minutos están en sus partidos.
    const headers = new Set((childrenRes.data ?? []).map((r) => r.tournament_id));
    matches = candidates.filter((e) => closed.has(e.id) && !headers.has(e.id));
  }

  let stats: { event_id: string; player_id: string; minutes_played: number }[] = [];
  let discarded: { event_id: string; player_id: string }[] = [];
  if (matches.length > 0 && roster.players.length > 0) {
    let statsQ = supabase
      .from('match_player_stats')
      .select('event_id, player_id, minutes_played')
      .in(
        'event_id',
        matches.map((m) => m.id),
      );
    // En un partido de torneo la convocatoria vive en la cabecera.
    let discardedQ = supabase
      .from('callup_decisions')
      .select('event_id, player_id')
      .eq('decision', 'discarded')
      .in('event_id', [...new Set(matches.map((m) => callupEventIdFor(m)))]);
    if (access.onlyPlayerIds) {
      statsQ = statsQ.in('player_id', access.onlyPlayerIds);
      discardedQ = discardedQ.in('player_id', access.onlyPlayerIds);
    }
    const [statsRes, discardedRes] = await Promise.all([statsQ, discardedQ]);
    stats = statsRes.data ?? [];
    discarded = discardedRes.data ?? [];
  }

  return {
    team,
    grid: buildMinutesGrid({
      matches,
      players: roster.players,
      memberships: roster.memberships,
      stats,
      discarded,
    }),
  };
}

/**
 * Equipos con informe para el índice `/informes`. Sale del MISMO scope que deja
 * abrir las cuadrículas, para que el índice no enseñe un equipo que luego no abre:
 *  - `all` → los equipos del club en la temporada activa.
 *  - `restricted` → los suyos (el scope ya es de la temporada activa).
 *  - `player` → los equipos en los que están ahora sus jugadores, en la temporada
 *    activa.
 *  - `none` → ninguno.
 * Por nombre.
 */
export async function listReportTeamsFromClient(
  supabase: DbClient,
  params: { clubId: string; role: Role; userId: string | null },
): Promise<TeamGridHeader[]> {
  const scope = await resolveAttendanceScopeFromClient(supabase, params);
  if (scope.kind === 'none') return [];

  let teamIds: string[] | null = null;
  if (scope.kind === 'restricted') teamIds = scope.teamIds;
  if (scope.kind === 'player') {
    const { data } = await supabase
      .from('team_members')
      .select('team_id')
      .in('player_id', scope.playerIds)
      .is('left_at', null);
    teamIds = [...new Set((data ?? []).map((r) => r.team_id))];
  }
  if (teamIds && teamIds.length === 0) return [];

  let q = supabase.from('teams').select('id, name, season').eq('club_id', params.clubId);
  if (teamIds) q = q.in('id', teamIds);
  if (scope.kind !== 'restricted') {
    q = q.eq('season', await getActiveSeasonLabelFromClient(supabase, params.clubId));
  }
  const { data } = await q;
  return (data ?? [])
    .map((t) => ({ id: t.id, name: t.name, season: t.season }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
}

/**
 * Quién mira una cuadrícula cuando la petición llega con el token de la app
 * nativa, que no tiene club activo: el club sale del EQUIPO y el rol, de la
 * membresía viva del usuario en ese club. null → no ve el equipo o no es de ese
 * club (la ruta responde 404). Lo demás lo decide el scope, igual que en la web.
 */
export async function resolveTeamReportViewerFromClient(
  supabase: DbClient,
  params: { teamId: string; userId: string },
): Promise<{ clubId: string; role: Role } | null> {
  const { data: team } = await supabase
    .from('teams')
    .select('club_id')
    .eq('id', params.teamId)
    .maybeSingle();
  if (!team) return null;
  const { data: membership } = await supabase
    .from('memberships')
    .select('role')
    .eq('profile_id', params.userId)
    .eq('club_id', team.club_id)
    .is('left_at', null)
    .maybeSingle();
  if (!membership) return null;
  return { clubId: team.club_id, role: membership.role as Role };
}
