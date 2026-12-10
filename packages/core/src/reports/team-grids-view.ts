/**
 * Lo que comparten la pantalla web y el PDF de las cuadrículas (PURO): el rango que
 * llega por la URL, el texto de cada celda de minutos y el reparto de columnas en
 * páginas. Vive en core porque `apps/web` no tiene runner de tests.
 */

import { dayBucketMadrid } from '../notifications/dedupe';
import {
  isValidReportRange,
  type AttendanceGrid,
  type AttendanceGridRow,
  type MinutesCell,
  type MinutesGrid,
  type MinutesGridRow,
  type ReportRange,
} from './team-grids';

/** Parámetros de la URL: `?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`. */
export type ReportRangeSearchParams = {
  desde?: string | string[];
  hasta?: string | string[];
};

/**
 * El rango de la URL si es válido; si falta o no lo es, el mes en curso (de Madrid)
 * hasta hoy. La pantalla y el PDF lo leen con esta misma función, así que el PDF
 * sale con el rango que se ve.
 */
export function resolveReportRange(sp: ReportRangeSearchParams, nowMs: number): ReportRange {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const desde = one(sp.desde);
  const hasta = one(sp.hasta);
  if (desde && hasta) {
    const range = { from: desde, to: hasta };
    if (isValidReportRange(range)) return range;
  }
  const today = dayBucketMadrid(new Date(nowMs));
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

/** Query string del rango, para enlazar al PDF con el mismo rango. */
export function reportRangeQuery(range: ReportRange): string {
  return new URLSearchParams({ desde: range.from, hasta: range.to }).toString();
}

/**
 * Texto de una celda de minutos. «0» convocado sin jugar y «—» no convocado
 * (decisión de Jose, 10-12-2026). Fuera del equipo: VACÍA, nunca «—»: «usarlo
 * también para quien no estaba en el equipo mezcla dos cosas y parece que al crío
 * no lo convocan» (Jose, 10-12-2026).
 */
export function minutesCellText(cell: MinutesCell): string {
  switch (cell.kind) {
    case 'played':
      return String(cell.minutes);
    case 'unused':
      return '0';
    case 'not_called':
      return '—';
    case 'not_in_team':
      return '';
  }
}

/** Total de asistencia de una fila: «fue / con lista», p. ej. «3/4». */
export function attendanceTotalText(row: Pick<AttendanceGridRow, 'attended' | 'marked'>): string {
  return `${row.attended}/${row.marked}`;
}

/**
 * Reparte las columnas en bloques de `size` como mucho, para el PDF: una temporada
 * tiene ~80 entrenos y no caben en una página. Sin columnas, un bloque vacío (la
 * página sale igual, con sus filas y el total).
 */
export function chunkGridColumns<T>(columns: readonly T[], size: number): T[][] {
  if (size < 1) throw new Error('chunkGridColumns: size < 1');
  if (columns.length === 0) return [[]];
  const out: T[][] = [];
  for (let i = 0; i < columns.length; i += size) out.push(columns.slice(i, i + size));
  return out;
}

/**
 * Rango de los informes en cuadrícula (decisión de Jose, 10-12-2026): la TEMPORADA
 * entera, un MES o unas FECHAS concretas. Viaja en la URL:
 *  - `?rango=temporada`
 *  - `?rango=mes&mes=YYYY-MM`
 *  - `?rango=fechas&desde=YYYY-MM-DD&hasta=YYYY-MM-DD`
 * Sin `rango` pero con `desde` y `hasta` válidos, son fechas: así siguen valiendo los
 * enlaces de antes y el PDF que pide la app con su mes. Lo demás, el mes en curso.
 */
export type ReportViewSearchParams = ReportRangeSearchParams & {
  rango?: string | string[];
  mes?: string | string[];
};

export type ReportView =
  | { mode: 'season'; season: string; range: ReportRange }
  | { mode: 'month'; month: string; range: ReportRange }
  | { mode: 'dates'; range: ReportRange };

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * La temporada `YYYY-YY` va del 1 de agosto al 31 de julio (el corte de
 * `currentSeason`), y no pasa de hoy. Un label que no se entiende cae a la
 * temporada de hoy.
 */
export function seasonReportRange(season: string, today: string): ReportRange {
  const m = /^(\d{4})-\d{2}$/.exec(season);
  const todayYear = Number(today.slice(0, 4));
  const startYear = m ? Number(m[1]) : today.slice(5, 7) >= '08' ? todayYear : todayYear - 1;
  const from = `${startYear}-08-01`;
  const end = `${startYear + 1}-07-31`;
  const to = end < today ? end : today;
  return { from, to: to < from ? from : to };
}

/** El mes `YYYY-MM`, del 1 al último día (o a hoy si es el mes en curso). null si no vale o es futuro. */
export function monthReportRange(month: string, today: string): ReportRange | null {
  if (!MONTH.test(month) || month > today.slice(0, 7)) return null;
  if (month === today.slice(0, 7)) return { from: `${month}-01`, to: today };
  const [y, mo] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

/** `YYYY-MM` desplazado `delta` meses. */
export function shiftReportMonth(month: string, delta: number): string {
  const [y, mo] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, mo - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** El rango que pide la URL. `season` es la temporada del EQUIPO que se mira. */
export function resolveReportView(
  sp: ReportViewSearchParams,
  nowMs: number,
  season: string,
): ReportView {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const today = dayBucketMadrid(new Date(nowMs));
  const rango = one(sp.rango);
  if (rango === 'temporada') {
    return { mode: 'season', season, range: seasonReportRange(season, today) };
  }
  if (rango === 'mes') {
    const month = one(sp.mes) ?? '';
    const range = monthReportRange(month, today);
    if (range) return { mode: 'month', month, range };
  }
  if (rango === 'fechas' || rango === undefined) {
    const desde = one(sp.desde);
    const hasta = one(sp.hasta);
    if (desde && hasta) {
      const range = { from: desde, to: hasta };
      if (isValidReportRange(range)) return { mode: 'dates', range };
    }
  }
  const month = today.slice(0, 7);
  return { mode: 'month', month, range: { from: `${month}-01`, to: today } };
}

/** Query string que `resolveReportView` vuelve a leer igual. */
export function reportViewQuery(
  view:
    | { mode: 'season' }
    | { mode: 'month'; month: string }
    | { mode: 'dates'; range: ReportRange },
): string {
  switch (view.mode) {
    case 'season':
      return new URLSearchParams({ rango: 'temporada' }).toString();
    case 'month':
      return new URLSearchParams({ rango: 'mes', mes: view.month }).toString();
    case 'dates':
      return new URLSearchParams({
        rango: 'fechas',
        desde: view.range.from,
        hasta: view.range.to,
      }).toString();
  }
}

/**
 * Los meses `YYYY-MM` que tienen alguna columna, en orden. La temporada se ve por
 * meses (decisión de Jose, 10-12-2026): ~80 entrenos no caben en columnas; un
 * mes sin ningún entreno o partido no sale.
 */
export function gridMonths(columns: readonly { date: string }[]): string[] {
  return [...new Set(columns.map((c) => c.date.slice(0, 7)))].sort();
}

export type MonthAttendance = { attended: number; marked: number };

/** Asistencia por meses: en cada mes, «fue / con lista» de ESE jugador. */
export function attendanceByMonth(grid: AttendanceGrid): {
  months: string[];
  rows: { row: AttendanceGridRow; cells: MonthAttendance[] }[];
} {
  const months = gridMonths(grid.columns);
  const rows = grid.rows.map((row) => {
    const cells = months.map(() => ({ attended: 0, marked: 0 }));
    row.cells.forEach((cell, i) => {
      const col = grid.columns[i];
      if (!col) return;
      const target = cells[months.indexOf(col.date.slice(0, 7))];
      if (!target) return;
      if (cell === 'attended' || cell === 'missed') target.marked += 1;
      if (cell === 'attended') target.attended += 1;
    });
    return { row, cells };
  });
  return { months, rows };
}

/** Texto de un mes de asistencia: «fue/con lista»; vacío si ese mes no tuvo lista. */
export function monthAttendanceText(cell: MonthAttendance): string {
  return cell.marked === 0 ? '' : attendanceTotalText(cell);
}

/**
 * Minutos por meses, con las MISMAS reglas que la celda de un partido: la suma si
 * jugó algún partido; «0» si fue convocado y no jugó ninguno; «—» si estaba en el
 * equipo y no lo convocaron; vacío si no estuvo en el equipo en todo el mes.
 */
export function minutesByMonth(grid: MinutesGrid): {
  months: string[];
  rows: { row: MinutesGridRow; cells: MinutesCell[] }[];
} {
  const months = gridMonths(grid.columns);
  const rank = { not_in_team: 0, not_called: 1, unused: 2, played: 3 } as const;
  const rows = grid.rows.map((row) => {
    const cells: MinutesCell[] = months.map(() => ({ kind: 'not_in_team' }));
    row.cells.forEach((cell, i) => {
      const col = grid.columns[i];
      if (!col) return;
      const m = months.indexOf(col.date.slice(0, 7));
      const prev = cells[m];
      if (!prev) return;
      if (cell.kind === 'played') {
        cells[m] = {
          kind: 'played',
          minutes: (prev.kind === 'played' ? prev.minutes : 0) + cell.minutes,
        };
      } else if (rank[cell.kind] > rank[prev.kind]) {
        cells[m] = cell;
      }
    });
    return { row, cells };
  });
  return { months, rows };
}
