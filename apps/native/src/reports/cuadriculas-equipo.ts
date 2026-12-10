import type { SupabaseClient } from '@supabase/supabase-js';
import {
  formatPlayerName,
  getTeamAttendanceGridFromClient,
  getTeamMinutesGridFromClient,
  type AttendanceGrid,
  type Database,
  type MinutesGrid,
  type ReportRange,
  type Role,
} from '@misterfc/core';
import { attendanceRowList, minutesRowList, type ChildGridList } from './cuadriculas-familia';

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

/** Las filas de la cuadrícula, en el orden de core (dorsal y nombre), con su lista. */
export function teamGridView(
  input: { kind: 'asistencia'; grid: AttendanceGrid } | { kind: 'minutos'; grid: MinutesGrid },
): TeamGridView {
  const { columns } = input.grid;
  const players =
    input.kind === 'asistencia'
      ? input.grid.rows.map((row) => ({
          playerId: row.player.playerId,
          label: playerLabel(row.player),
          list: attendanceRowList(columns, row),
        }))
      : input.grid.rows.map((row) => ({
          playerId: row.player.playerId,
          label: playerLabel(row.player),
          list: minutesRowList(columns, row),
        }));
  return { noEvents: columns.length === 0, players };
}

/** Carga la cuadrícula del equipo con el rol real del club. null = no la ve. */
export async function loadTeamGridView(
  sb: SupabaseClient<Database>,
  params: {
    clubId: string;
    role: Role;
    userId: string;
    teamId: string;
    kind: GridKind;
    range: ReportRange;
  },
): Promise<TeamGridView | null> {
  const { kind, ...rest } = params;
  if (kind === 'asistencia') {
    const out = await getTeamAttendanceGridFromClient(sb, rest);
    return out ? teamGridView({ kind, grid: out.grid }) : null;
  }
  const out = await getTeamMinutesGridFromClient(sb, rest);
  return out ? teamGridView({ kind, grid: out.grid }) : null;
}
