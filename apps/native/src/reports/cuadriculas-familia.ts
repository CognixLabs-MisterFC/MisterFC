import type { SupabaseClient } from '@supabase/supabase-js';
import {
  attendanceTotalText,
  getTeamAttendanceGridFromClient,
  getTeamMinutesGridFromClient,
  listReportTeamsFromClient,
  minutesCellText,
  type Database,
  type AttendanceCell,
  type AttendanceGrid,
  type AttendanceGridRow,
  type GridColumn,
  type MinutesGrid,
  type MinutesGridRow,
  type ReportRange,
  type TeamGridHeader,
} from '@misterfc/core';

/**
 * Asistencia y minutos del HIJO ACTIVO en la app (vista de familia del bloque de
 * informes). Lo PURO de la pantalla: el mes que se mira, la lista por fecha de una
 * fila de la cuadrícula y qué equipos se enseñan. Los datos y quién ve qué son de
 * core (`getTeam*GridFromClient`), los mismos que la web.
 *
 * En el móvil no hay tabla: con una sola fila, una lista por fecha.
 */

/** Mes 'YYYY-MM' de una fecha civil 'YYYY-MM-DD'. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** El mes 'YYYY-MM' desplazado `delta` meses. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * El rango de un mes: del día 1 al último, sin pasar de hoy. El mes en curso da lo
 * mismo que el defecto de la web (`resolveReportRange`: del 1 a hoy).
 */
export function monthRange(month: string, today: string): ReportRange {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { from: `${month}-01`, to: last < today ? last : today };
}

/** Una línea de la lista: el evento y lo que pone su celda. */
export type ChildDayEntry = {
  column: GridColumn;
  /** «✓», «✗» o vacío (sin lista) en asistencia; el texto de la celda en minutos. */
  mark: string;
};

export type ChildGridList = { entries: ChildDayEntry[]; total: string };

const ATTENDANCE_MARK: Record<Exclude<AttendanceCell, 'not_in_team'>, string> = {
  attended: '✓',
  missed: '✗',
  no_mark: '',
};

/**
 * Una fila de la cuadrícula de asistencia como lista por fecha. Las fechas en las que
 * no estaba en el equipo no salen: en la tabla son una celda vacía; en una lista
 * serían una línea que no dice nada. La usan la familia (su hijo) y el staff (cada
 * jugador del equipo).
 */
export function attendanceRowList(
  columns: readonly GridColumn[],
  row: AttendanceGridRow,
): ChildGridList {
  const entries: ChildDayEntry[] = [];
  columns.forEach((column, i) => {
    const cell = row.cells[i];
    if (cell === undefined || cell === 'not_in_team') return;
    entries.push({ column, mark: ATTENDANCE_MARK[cell] });
  });
  return { entries, total: attendanceTotalText(row) };
}

/** Lo mismo con minutos: «0» convocado sin jugar, «—» no convocado (core). */
export function minutesRowList(columns: readonly GridColumn[], row: MinutesGridRow): ChildGridList {
  const entries: ChildDayEntry[] = [];
  columns.forEach((column, i) => {
    const cell = row.cells[i];
    if (cell === undefined || cell.kind === 'not_in_team') return;
    entries.push({ column, mark: minutesCellText(cell) });
  });
  return { entries, total: String(row.totalMinutes) };
}

/** La fila del jugador en la cuadrícula de asistencia. null = no tiene fila ahí. */
export function childAttendanceList(grid: AttendanceGrid, playerId: string): ChildGridList | null {
  const row = grid.rows.find((r) => r.player.playerId === playerId);
  return row ? attendanceRowList(grid.columns, row) : null;
}

/** La fila del jugador en la cuadrícula de minutos. null = no tiene fila ahí. */
export function childMinutesList(grid: MinutesGrid, playerId: string): ChildGridList | null {
  const row = grid.rows.find((r) => r.player.playerId === playerId);
  return row ? minutesRowList(grid.columns, row) : null;
}

export type ChildTeamReport = {
  team: TeamGridHeader;
  attendance: ChildGridList | null;
  minutes: ChildGridList | null;
};

/**
 * Los equipos que se enseñan: aquellos en los que el jugador tiene fila en alguna de
 * las dos cuadrículas. Un hermano en otro equipo trae ese equipo en la lista de la
 * cuenta; sin esto saldría una tarjeta vacía para el hijo que se está mirando.
 */
export function childTeamReports(
  teams: readonly {
    team: TeamGridHeader;
    attendance: AttendanceGrid | null;
    minutes: MinutesGrid | null;
  }[],
  playerId: string,
): ChildTeamReport[] {
  const out: ChildTeamReport[] = [];
  for (const t of teams) {
    const attendance = t.attendance ? childAttendanceList(t.attendance, playerId) : null;
    const minutes = t.minutes ? childMinutesList(t.minutes, playerId) : null;
    if (!attendance && !minutes) continue;
    out.push({ team: t.team, attendance, minutes });
  }
  return out;
}

/**
 * Carga lo de la pantalla: los equipos que core deja ver, sus dos cuadrículas en el
 * rango y, de ellas, el hijo activo.
 *
 * El rol va FIJO a `jugador`, sea cual sea el de club: esta es la zona de familia, y
 * un director que además es tutor mira aquí a su hijo, no el club entero. Con ese rol
 * core pide solo los jugadores vinculados a la cuenta.
 */
export async function loadChildTeamReports(
  sb: SupabaseClient<Database>,
  params: { clubId: string; userId: string; playerId: string; range: ReportRange },
): Promise<ChildTeamReport[]> {
  const scope = { clubId: params.clubId, role: 'jugador' as const, userId: params.userId };
  const teams = await listReportTeamsFromClient(sb, scope);
  const grids = await Promise.all(
    teams.map(async (team) => {
      const p = { ...scope, teamId: team.id, range: params.range };
      const [attendance, minutes] = await Promise.all([
        getTeamAttendanceGridFromClient(sb, p),
        getTeamMinutesGridFromClient(sb, p),
      ]);
      return { team, attendance: attendance?.grid ?? null, minutes: minutes?.grid ?? null };
    }),
  );
  return childTeamReports(grids, params.playerId);
}

/** Ruta del PDF en la web, con el mismo rango que la pantalla. */
export function gridPdfPath(
  locale: string,
  teamId: string,
  kind: 'asistencia' | 'minutos',
  range: ReportRange,
): string {
  const qs = new URLSearchParams({ desde: range.from, hasta: range.to }).toString();
  return `/${locale}/equipos/${teamId}/informes/${kind}/pdf?${qs}`;
}
