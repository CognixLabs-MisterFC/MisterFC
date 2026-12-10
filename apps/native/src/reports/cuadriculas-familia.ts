import type { SupabaseClient } from '@supabase/supabase-js';
import {
  attendanceByMonth,
  attendanceTotalText,
  getTeamAttendanceGridFromClient,
  getTeamMinutesGridFromClient,
  listReportTeamsFromClient,
  minutesByMonth,
  minutesCellText,
  monthAttendanceText,
  reportViewQuery,
  seasonReportRange,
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

/**
 * Lo que se mira (decisión de Jose, 10-12-2026): un MES, o la TEMPORADA entera. En el
 * móvil no hay fechas concretas. La temporada es la de cada EQUIPO (1 de agosto a 31
 * de julio, sin pasar de hoy), así que su rango se calcula al cargar cada equipo.
 */
export type GridPeriod = { mode: 'month'; range: ReportRange } | { mode: 'season'; today: string };

/** El rango del periodo para un equipo de la temporada `season`. */
export function periodRange(period: GridPeriod, season: string): ReportRange {
  return period.mode === 'month' ? period.range : seasonReportRange(season, period.today);
}

/** Una línea de la lista: el evento y lo que pone su celda. */
export type ChildDayEntry = {
  column: GridColumn;
  /** «✓», «✗» o vacío (sin lista) en asistencia; el texto de la celda en minutos. */
  mark: string;
};

/** Una línea de la temporada: el mes 'YYYY-MM' y lo que pone (core, como la web). */
export type MonthEntry = { month: string; mark: string };

/**
 * `months`, solo en la temporada: el detalle va agrupado por mes, porque ~80 entrenos
 * serían ~80 líneas (decisión de Jose, 10-12-2026). Entonces `entries` va vacío.
 */
export type ChildGridList = { entries: ChildDayEntry[]; total: string; months?: MonthEntry[] };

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

/**
 * Cada fila de asistencia, agrupada por meses (en el orden de `grid.rows`). Un mes
 * sin nada que decir (sin lista o fuera del equipo, celda vacía en la web) no sale.
 */
export function attendanceMonthLists(grid: AttendanceGrid): ChildGridList[] {
  const byMonth = attendanceByMonth(grid);
  return byMonth.rows.map(({ row, cells }) => ({
    entries: [],
    total: attendanceTotalText(row),
    months: byMonth.months
      .map((month, i) => ({ month, mark: cells[i] ? monthAttendanceText(cells[i]) : '' }))
      .filter((m) => m.mark !== ''),
  }));
}

/** Lo mismo con minutos: la suma; «0» convocado sin jugar; «—» no convocado. */
export function minutesMonthLists(grid: MinutesGrid): ChildGridList[] {
  const byMonth = minutesByMonth(grid);
  return byMonth.rows.map(({ row, cells }) => ({
    entries: [],
    total: String(row.totalMinutes),
    months: byMonth.months
      .map((month, i) => ({ month, mark: cells[i] ? minutesCellText(cells[i]) : '' }))
      .filter((m) => m.mark !== ''),
  }));
}

/** La fila del jugador en la cuadrícula de asistencia. null = no tiene fila ahí. */
export function childAttendanceList(
  grid: AttendanceGrid,
  playerId: string,
  byMonth = false,
): ChildGridList | null {
  const i = grid.rows.findIndex((r) => r.player.playerId === playerId);
  const row = grid.rows[i];
  if (!row) return null;
  return byMonth ? (attendanceMonthLists(grid)[i] ?? null) : attendanceRowList(grid.columns, row);
}

/** La fila del jugador en la cuadrícula de minutos. null = no tiene fila ahí. */
export function childMinutesList(
  grid: MinutesGrid,
  playerId: string,
  byMonth = false,
): ChildGridList | null {
  const i = grid.rows.findIndex((r) => r.player.playerId === playerId);
  const row = grid.rows[i];
  if (!row) return null;
  return byMonth ? (minutesMonthLists(grid)[i] ?? null) : minutesRowList(grid.columns, row);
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
  byMonth = false,
): ChildTeamReport[] {
  const out: ChildTeamReport[] = [];
  for (const t of teams) {
    const attendance = t.attendance ? childAttendanceList(t.attendance, playerId, byMonth) : null;
    const minutes = t.minutes ? childMinutesList(t.minutes, playerId, byMonth) : null;
    if (!attendance && !minutes) continue;
    out.push({ team: t.team, attendance, minutes });
  }
  return out;
}

/**
 * Carga lo de la pantalla: los equipos que core deja ver, sus dos cuadrículas en el
 * periodo (en la temporada, la de CADA equipo) y, de ellas, el hijo activo.
 *
 * El rol va FIJO a `jugador`, sea cual sea el de club: esta es la zona de familia, y
 * un director que además es tutor mira aquí a su hijo, no el club entero. Con ese rol
 * core pide solo los jugadores vinculados a la cuenta.
 */
export async function loadChildTeamReports(
  sb: SupabaseClient<Database>,
  params: { clubId: string; userId: string; playerId: string; period: GridPeriod },
): Promise<ChildTeamReport[]> {
  const scope = { clubId: params.clubId, role: 'jugador' as const, userId: params.userId };
  const teams = await listReportTeamsFromClient(sb, scope);
  const grids = await Promise.all(
    teams.map(async (team) => {
      const p = { ...scope, teamId: team.id, range: periodRange(params.period, team.season) };
      const [attendance, minutes] = await Promise.all([
        getTeamAttendanceGridFromClient(sb, p),
        getTeamMinutesGridFromClient(sb, p),
      ]);
      return { team, attendance: attendance?.grid ?? null, minutes: minutes?.grid ?? null };
    }),
  );
  return childTeamReports(grids, params.playerId, params.period.mode === 'season');
}

/**
 * Ruta del PDF en la web, con el mismo periodo que la pantalla. El mes va como
 * `desde`/`hasta` (la web lo lee como fechas, por días); la temporada, como
 * `rango=temporada`: la web la calcula con la temporada del equipo y la saca por
 * meses, como la pantalla.
 */
export function gridPdfPath(
  locale: string,
  teamId: string,
  kind: 'asistencia' | 'minutos',
  period: GridPeriod,
): string {
  const qs =
    period.mode === 'season'
      ? reportViewQuery({ mode: 'season' })
      : new URLSearchParams({ desde: period.range.from, hasta: period.range.to }).toString();
  return `/${locale}/equipos/${teamId}/informes/${kind}/pdf?${qs}`;
}
