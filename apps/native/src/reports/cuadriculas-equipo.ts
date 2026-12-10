import type { SupabaseClient } from '@supabase/supabase-js';
import {
  formatPlayerName,
  getTeamAttendanceGridFromClient,
  getTeamGridHeaderFromClient,
  getTeamMinutesGridFromClient,
  type AttendanceGrid,
  type Database,
  type MinutesGrid,
  type Role,
} from '@misterfc/core';
import {
  attendanceMonthLists,
  attendanceRowList,
  minutesMonthLists,
  minutesRowList,
  periodRange,
  type ChildGridList,
  type GridPeriod,
} from './cuadriculas-familia';

/**
 * Asistencia o minutos de UN equipo para entrenador y dirección en la app. En el
 * móvil no hay tabla ancha: una lista de jugadores con su total y, al tocar uno, su
 * detalle por fecha (decisión de Jose, 10-12-2026). El detalle es la MISMA lista que
 * ve la familia.
 *
 * Quién ve qué lo decide core con el rol REAL del club, como en la web: el entrenador,
 * sus equipos; la dirección, todos. null = no ve ese equipo.
 */

export type GridKind = 'asistencia' | 'minutos';

export type TeamPlayerLine = {
  playerId: string;
  /** «7. Apellido, Nombre», como la web y el PDF; sin dorsal, sin número. */
  label: string;
  list: ChildGridList;
};

export type TeamGridView = {
  /** No hay eventos en el rango: la lista de jugadores no diría nada. */
  noEvents: boolean;
  players: TeamPlayerLine[];
};

function playerLabel(p: { dorsal: number | null; firstName: string; lastName: string | null }) {
  return `${p.dorsal != null ? `${p.dorsal}. ` : ''}${formatPlayerName(p.firstName, p.lastName)}`;
}

/**
 * Las filas de la cuadrícula, en el orden de core (dorsal y nombre), con su lista: por
 * fecha, o agrupada por mes en la temporada (`byMonth`).
 */
export function teamGridView(
  input: { kind: 'asistencia'; grid: AttendanceGrid } | { kind: 'minutos'; grid: MinutesGrid },
  byMonth = false,
): TeamGridView {
  const { columns } = input.grid;
  let lists: ChildGridList[];
  if (input.kind === 'asistencia') {
    const { grid } = input;
    lists = byMonth
      ? attendanceMonthLists(grid)
      : grid.rows.map((row) => attendanceRowList(columns, row));
  } else {
    const { grid } = input;
    lists = byMonth
      ? minutesMonthLists(grid)
      : grid.rows.map((row) => minutesRowList(columns, row));
  }
  const players = input.grid.rows.map((row, i) => ({
    playerId: row.player.playerId,
    label: playerLabel(row.player),
    list: lists[i] ?? { entries: [], total: '' },
  }));
  return { noEvents: columns.length === 0, players };
}

/**
 * Carga la cuadrícula del equipo con el rol real del club. null = no la ve. En la
 * temporada hace falta antes la del EQUIPO (no la del club): sale de su cabecera, que
 * no decide si se ve (eso lo hace la cuadrícula).
 */
export async function loadTeamGridView(
  sb: SupabaseClient<Database>,
  params: {
    clubId: string;
    role: Role;
    userId: string;
    teamId: string;
    kind: GridKind;
    period: GridPeriod;
  },
): Promise<TeamGridView | null> {
  const { kind, period, ...scope } = params;
  let season = '';
  if (period.mode === 'season') {
    const header = await getTeamGridHeaderFromClient(sb, {
      clubId: scope.clubId,
      teamId: scope.teamId,
    });
    if (!header) return null;
    season = header.season;
  }
  const rest = { ...scope, range: periodRange(period, season) };
  const byMonth = period.mode === 'season';
  if (kind === 'asistencia') {
    const out = await getTeamAttendanceGridFromClient(sb, rest);
    return out ? teamGridView({ kind, grid: out.grid }, byMonth) : null;
  }
  const out = await getTeamMinutesGridFromClient(sb, rest);
  return out ? teamGridView({ kind, grid: out.grid }, byMonth) : null;
}
