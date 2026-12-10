/**
 * Lo que comparten la pantalla web y el PDF de las cuadrículas (PURO): el rango que
 * llega por la URL, el texto de cada celda de minutos y el reparto de columnas en
 * páginas. Vive en core porque `apps/web` no tiene runner de tests.
 */

import { dayBucketMadrid } from '../notifications/dedupe';
import {
  isValidReportRange,
  type AttendanceGridRow,
  type MinutesCell,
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
