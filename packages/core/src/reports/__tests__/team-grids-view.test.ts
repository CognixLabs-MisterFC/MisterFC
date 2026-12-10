import { describe, expect, it } from 'vitest';
import {
  attendanceTotalText,
  chunkGridColumns,
  minutesCellText,
  reportRangeQuery,
  resolveReportRange,
} from '../team-grids-view';

const NOW = Date.parse('2026-12-10T12:00:00Z');

describe('resolveReportRange', () => {
  it('usa el rango de la URL si es válido', () => {
    expect(resolveReportRange({ desde: '2026-09-01', hasta: '2026-11-30' }, NOW)).toEqual({
      from: '2026-09-01',
      to: '2026-11-30',
    });
  });

  it('sin rango, el mes en curso hasta hoy', () => {
    expect(resolveReportRange({}, NOW)).toEqual({ from: '2026-12-01', to: '2026-12-10' });
  });

  it('el «hoy» es el de Madrid: las 23:30 UTC del 30-11 ya son 1 de diciembre', () => {
    expect(resolveReportRange({}, Date.parse('2026-11-30T23:30:00Z'))).toEqual({
      from: '2026-12-01',
      to: '2026-12-01',
    });
  });

  it('un rango inválido o a medias cae al mes en curso', () => {
    const mes = { from: '2026-12-01', to: '2026-12-10' };
    expect(resolveReportRange({ desde: '2026-11-30', hasta: '2026-11-01' }, NOW)).toEqual(mes);
    expect(resolveReportRange({ desde: '2026-02-30', hasta: '2026-03-01' }, NOW)).toEqual(mes);
    expect(resolveReportRange({ desde: '2026-09-01' }, NOW)).toEqual(mes);
  });

  it('con el parámetro repetido, vale el primero', () => {
    expect(resolveReportRange({ desde: ['2026-09-01', 'x'], hasta: ['2026-09-30'] }, NOW)).toEqual({
      from: '2026-09-01',
      to: '2026-09-30',
    });
  });

  it('reportRangeQuery da la query que resolveReportRange vuelve a leer igual', () => {
    const range = { from: '2026-09-01', to: '2026-09-30' };
    const q = reportRangeQuery(range);
    expect(q).toBe('desde=2026-09-01&hasta=2026-09-30');
    const sp = Object.fromEntries(new URLSearchParams(q));
    expect(resolveReportRange(sp, NOW)).toEqual(range);
  });
});

describe('minutesCellText', () => {
  it('minutos, «0» convocado sin jugar, «—» no convocado y VACÍA fuera del equipo', () => {
    expect(minutesCellText({ kind: 'played', minutes: 45 })).toBe('45');
    expect(minutesCellText({ kind: 'played', minutes: 0 })).toBe('0');
    expect(minutesCellText({ kind: 'unused' })).toBe('0');
    expect(minutesCellText({ kind: 'not_called' })).toBe('—');
    expect(minutesCellText({ kind: 'not_in_team' })).toBe('');
  });
});

describe('attendanceTotalText', () => {
  it('«fue / con lista»', () => {
    expect(attendanceTotalText({ attended: 3, marked: 4 })).toBe('3/4');
    expect(attendanceTotalText({ attended: 0, marked: 0 })).toBe('0/0');
  });
});

describe('chunkGridColumns', () => {
  it('bloques de como mucho `size`, en orden y sin perder ninguna', () => {
    const cols = Array.from({ length: 45 }, (_, i) => i);
    const chunks = chunkGridColumns(cols, 20);
    expect(chunks.map((c) => c.length)).toEqual([20, 20, 5]);
    expect(chunks.flat()).toEqual(cols);
  });

  it('sin columnas, un bloque vacío', () => {
    expect(chunkGridColumns([], 20)).toEqual([[]]);
  });
});
