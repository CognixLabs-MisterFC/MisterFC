import { describe, expect, it } from 'vitest';
import type { AttendanceGrid, GridColumn, MinutesGrid } from '../team-grids';
import {
  attendanceByMonth,
  gridMonths,
  minutesByMonth,
  minutesCellText,
  monthAttendanceText,
  monthReportRange,
  reportViewQuery,
  resolveReportView,
  seasonReportRange,
  shiftReportMonth,
} from '../team-grids-view';

const NOW = Date.parse('2026-12-10T12:00:00Z');

function col(eventId: string, date: string): GridColumn {
  return { eventId, startsAt: `${date}T17:00:00Z`, date, title: eventId, opponentName: null };
}

const player = (id: string) => ({ playerId: id, firstName: id, lastName: null, dorsal: null });

describe('seasonReportRange', () => {
  it('del 1 de agosto a hoy en la temporada en curso', () => {
    expect(seasonReportRange('2026-27', '2026-12-10')).toEqual({
      from: '2026-08-01',
      to: '2026-12-10',
    });
  });

  it('una temporada pasada acaba el 31 de julio', () => {
    expect(seasonReportRange('2025-26', '2026-12-10')).toEqual({
      from: '2025-08-01',
      to: '2026-07-31',
    });
  });

  it('una temporada que aún no ha empezado no da un rango al revés', () => {
    expect(seasonReportRange('2027-28', '2026-12-10')).toEqual({
      from: '2027-08-01',
      to: '2027-08-01',
    });
  });

  it('un label que no se entiende cae a la temporada de hoy', () => {
    expect(seasonReportRange('x', '2026-03-05')).toEqual({ from: '2025-08-01', to: '2026-03-05' });
    expect(seasonReportRange('x', '2026-08-01')).toEqual({ from: '2026-08-01', to: '2026-08-01' });
  });
});

describe('monthReportRange y shiftReportMonth', () => {
  it('un mes pasado entero, con su último día real', () => {
    expect(monthReportRange('2026-02', '2026-12-10')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(monthReportRange('2024-02', '2026-12-10')?.to).toBe('2024-02-29');
  });

  it('el mes en curso, hasta hoy; uno futuro o mal escrito, null', () => {
    expect(monthReportRange('2026-12', '2026-12-10')).toEqual({
      from: '2026-12-01',
      to: '2026-12-10',
    });
    expect(monthReportRange('2027-01', '2026-12-10')).toBeNull();
    expect(monthReportRange('2026-13', '2026-12-10')).toBeNull();
  });

  it('desplaza cruzando el año', () => {
    expect(shiftReportMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftReportMonth('2026-12', 1)).toBe('2027-01');
  });
});

describe('resolveReportView', () => {
  it('temporada: la del equipo', () => {
    expect(resolveReportView({ rango: 'temporada' }, NOW, '2025-26')).toEqual({
      mode: 'season',
      season: '2025-26',
      range: { from: '2025-08-01', to: '2026-07-31' },
    });
  });

  it('mes', () => {
    expect(resolveReportView({ rango: 'mes', mes: '2026-10' }, NOW, '2026-27')).toEqual({
      mode: 'month',
      month: '2026-10',
      range: { from: '2026-10-01', to: '2026-10-31' },
    });
  });

  it('fechas, aunque sean cuatro meses: nunca se agrupan', () => {
    const v = resolveReportView(
      { rango: 'fechas', desde: '2026-08-01', hasta: '2026-11-30' },
      NOW,
      '2026-27',
    );
    expect(v).toEqual({ mode: 'dates', range: { from: '2026-08-01', to: '2026-11-30' } });
  });

  it('sin rango pero con desde/hasta (enlaces de antes, PDF de la app): fechas', () => {
    expect(
      resolveReportView({ desde: '2026-11-01', hasta: '2026-11-30' }, NOW, '2026-27').mode,
    ).toBe('dates');
  });

  it('lo que no vale cae al mes en curso hasta hoy', () => {
    const mes = {
      mode: 'month',
      month: '2026-12',
      range: { from: '2026-12-01', to: '2026-12-10' },
    };
    expect(resolveReportView({}, NOW, '2026-27')).toEqual(mes);
    expect(resolveReportView({ rango: 'mes', mes: '2027-01' }, NOW, '2026-27')).toEqual(mes);
    expect(resolveReportView({ rango: 'fechas', desde: '2026-11-30' }, NOW, '2026-27')).toEqual(
      mes,
    );
    expect(
      resolveReportView(
        { rango: 'otro', desde: '2026-11-01', hasta: '2026-11-30' },
        NOW,
        '2026-27',
      ),
    ).toEqual(mes);
  });

  it('reportViewQuery da la query que resolveReportView vuelve a leer igual', () => {
    const views = [
      resolveReportView({ rango: 'temporada' }, NOW, '2026-27'),
      resolveReportView({ rango: 'mes', mes: '2026-09' }, NOW, '2026-27'),
      resolveReportView(
        { rango: 'fechas', desde: '2026-09-03', hasta: '2026-10-20' },
        NOW,
        '2026-27',
      ),
    ];
    for (const v of views) {
      const sp = Object.fromEntries(new URLSearchParams(reportViewQuery(v)));
      expect(resolveReportView(sp, NOW, '2026-27')).toEqual(v);
    }
  });
});

describe('agrupado por meses (temporada)', () => {
  const columns = [
    col('e1', '2026-09-02'),
    col('e2', '2026-09-20'),
    col('e3', '2026-10-05'),
    col('e4', '2026-12-01'),
  ];

  it('gridMonths: solo los meses con alguna columna, en orden', () => {
    expect(gridMonths([...columns].reverse())).toEqual(['2026-09', '2026-10', '2026-12']);
  });

  it('asistencia: «fue/con lista» de cada mes; vacío si ese mes no tuvo lista', () => {
    const grid: AttendanceGrid = {
      columns,
      rows: [
        {
          player: player('a'),
          attended: 2,
          marked: 3,
          cells: ['attended', 'missed', 'no_mark', 'attended'],
        },
        {
          player: player('b'),
          attended: 0,
          marked: 1,
          cells: ['not_in_team', 'not_in_team', 'missed', 'no_mark'],
        },
      ],
    };
    const g = attendanceByMonth(grid);
    expect(g.months).toEqual(['2026-09', '2026-10', '2026-12']);
    expect(g.rows.map((r) => r.cells.map(monthAttendanceText))).toEqual([
      ['1/2', '', '1/1'],
      ['', '0/1', ''],
    ]);
    expect(g.rows[0]?.row.player.playerId).toBe('a');
  });

  it('minutos: suma; «0» convocado sin jugar; «—» no convocado; vacío fuera del equipo', () => {
    const grid: MinutesGrid = {
      columns,
      rows: [
        {
          player: player('a'),
          totalMinutes: 100,
          cells: [
            { kind: 'played', minutes: 60 },
            { kind: 'played', minutes: 40 },
            { kind: 'unused' },
            { kind: 'not_called' },
          ],
        },
        {
          player: player('b'),
          totalMinutes: 0,
          cells: [
            { kind: 'not_in_team' },
            { kind: 'not_called' },
            { kind: 'not_in_team' },
            { kind: 'unused' },
          ],
        },
        {
          player: player('c'),
          totalMinutes: 5,
          cells: [
            { kind: 'unused' },
            { kind: 'played', minutes: 5 },
            { kind: 'not_called' },
            { kind: 'not_in_team' },
          ],
        },
        {
          // Un mes con un partido sin convocar y otro convocado sin jugar: «0», no «—».
          player: player('d'),
          totalMinutes: 0,
          cells: [
            { kind: 'not_called' },
            { kind: 'unused' },
            { kind: 'not_in_team' },
            { kind: 'not_in_team' },
          ],
        },
      ],
    };
    expect(minutesByMonth(grid).rows.map((r) => r.cells.map(minutesCellText))).toEqual([
      ['100', '0', '—'],
      ['—', '', '0'],
      ['5', '—', ''],
      ['0', '', ''],
    ]);
  });
});
