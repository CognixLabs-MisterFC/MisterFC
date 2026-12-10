import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AttendanceGrid, Database, GridColumn, MinutesGrid } from '@misterfc/core';
import {
  childAttendanceList,
  childMinutesList,
  childTeamReports,
  gridPdfPath,
  loadChildTeamReports,
  monthRange,
  shiftMonth,
} from './cuadriculas-familia';

const core = vi.hoisted(() => ({
  listReportTeamsFromClient: vi.fn(),
  getTeamAttendanceGridFromClient: vi.fn(),
  getTeamMinutesGridFromClient: vi.fn(),
}));
vi.mock('@misterfc/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@misterfc/core')>()),
  ...core,
}));

const col = (eventId: string, date: string): GridColumn => ({
  eventId,
  startsAt: `${date}T17:00:00Z`,
  date,
  title: 'Entreno',
  opponentName: null,
});
const player = (playerId: string) => ({
  playerId,
  firstName: playerId,
  lastName: null,
  dorsal: null,
});

const columns = [col('e1', '2026-11-03'), col('e2', '2026-11-05'), col('e3', '2026-11-10')];

const attendance: AttendanceGrid = {
  columns,
  rows: [
    {
      player: player('hermano'),
      attended: 1,
      marked: 1,
      cells: ['attended', 'not_in_team', 'no_mark'],
    },
    {
      player: player('hijo'),
      attended: 1,
      marked: 2,
      cells: ['not_in_team', 'attended', 'missed'],
    },
  ],
};

const minutes: MinutesGrid = {
  columns,
  rows: [
    {
      player: player('hijo'),
      totalMinutes: 40,
      cells: [{ kind: 'not_in_team' }, { kind: 'played', minutes: 40 }, { kind: 'not_called' }],
    },
  ],
};

describe('monthRange y shiftMonth', () => {
  it('el mes en curso: del día 1 a hoy (como el defecto de la web)', () => {
    expect(monthRange('2026-12', '2026-12-10')).toEqual({ from: '2026-12-01', to: '2026-12-10' });
  });

  it('un mes pasado: entero, hasta su último día (febrero bisiesto incluido)', () => {
    expect(monthRange('2026-11', '2026-12-10')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(monthRange('2028-02', '2028-12-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('cruza el año en los dos sentidos', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
});

describe('childAttendanceList', () => {
  it('solo la fila del hijo, sin las fechas en que no estaba en el equipo', () => {
    expect(childAttendanceList(attendance, 'hijo')).toEqual({
      entries: [
        { column: columns[1], mark: '✓' },
        { column: columns[2], mark: '✗' },
      ],
      total: '1/2',
    });
  });

  it('sin lista ese día: la línea sale, con la marca vacía', () => {
    expect(childAttendanceList(attendance, 'hermano')?.entries.map((e) => e.mark)).toEqual([
      '✓',
      '',
    ]);
  });

  it('sin fila en el equipo → null', () => {
    expect(childAttendanceList(attendance, 'otro')).toBeNull();
  });
});

describe('childMinutesList', () => {
  it('el texto de core: minutos y «—» no convocado; fuera del equipo no sale', () => {
    expect(childMinutesList(minutes, 'hijo')).toEqual({
      entries: [
        { column: columns[1], mark: '40' },
        { column: columns[2], mark: '—' },
      ],
      total: '40',
    });
  });
});

describe('childTeamReports', () => {
  const team = (id: string) => ({ id, name: id, season: '2026-27' });

  it('solo los equipos en los que el hijo tiene fila: el del hermano no sale vacío', () => {
    const out = childTeamReports(
      [
        {
          team: team('del-hermano'),
          attendance: { columns, rows: [attendance.rows[0]!] },
          minutes: null,
        },
        { team: team('del-hijo'), attendance, minutes },
      ],
      'hijo',
    );
    expect(out.map((r) => r.team.id)).toEqual(['del-hijo']);
    expect(out[0]?.attendance?.total).toBe('1/2');
    expect(out[0]?.minutes?.total).toBe('40');
  });

  it('con fila solo en una de las dos cuadrículas, el equipo sale con esa', () => {
    const out = childTeamReports([{ team: team('t'), attendance: null, minutes }], 'hijo');
    expect(out).toHaveLength(1);
    expect(out[0]?.attendance).toBeNull();
  });
});

describe('gridPdfPath', () => {
  it('la ruta del PDF de la web, con el rango de la pantalla', () => {
    expect(
      gridPdfPath('va', 't-1', 'minutos', {
        mode: 'month',
        range: { from: '2026-11-01', to: '2026-11-30' },
      }),
    ).toBe('/va/equipos/t-1/informes/minutos/pdf?desde=2026-11-01&hasta=2026-11-30');
  });

  it('la temporada: `rango=temporada` (la web la calcula con la del equipo, por meses)', () => {
    expect(gridPdfPath('es', 't-1', 'asistencia', { mode: 'season', today: '2026-12-10' })).toBe(
      '/es/equipos/t-1/informes/asistencia/pdf?rango=temporada',
    );
  });
});

describe('loadChildTeamReports', () => {
  it('pide a core con rol `jugador` FIJO (zona de familia), y devuelve al hijo activo', async () => {
    const team = { id: 't-1', name: 'Alevín A', season: '2026-27' };
    core.listReportTeamsFromClient.mockResolvedValue([team]);
    core.getTeamAttendanceGridFromClient.mockResolvedValue({ team, grid: attendance });
    core.getTeamMinutesGridFromClient.mockResolvedValue({ team, grid: minutes });
    const sb = {} as SupabaseClient<Database>;
    const range = { from: '2026-11-01', to: '2026-11-30' };

    const out = await loadChildTeamReports(sb, {
      clubId: 'club-1',
      userId: 'u-1',
      playerId: 'hijo',
      period: { mode: 'month', range },
    });

    const scope = { clubId: 'club-1', role: 'jugador', userId: 'u-1' };
    expect(core.listReportTeamsFromClient).toHaveBeenCalledWith(sb, scope);
    expect(core.getTeamAttendanceGridFromClient).toHaveBeenCalledWith(sb, {
      ...scope,
      teamId: 't-1',
      range,
    });
    expect(core.getTeamMinutesGridFromClient).toHaveBeenCalledWith(sb, {
      ...scope,
      teamId: 't-1',
      range,
    });
    expect(out.map((r) => [r.team.id, r.attendance?.total, r.minutes?.total])).toEqual([
      ['t-1', '1/2', '40'],
    ]);
  });

  it('temporada: el rango de CADA equipo con su temporada, y el detalle por mes', async () => {
    const actual = { id: 't-1', name: 'Alevín A', season: '2026-27' };
    const pasado = { id: 't-0', name: 'Benjamín A', season: '2025-26' };
    core.listReportTeamsFromClient.mockResolvedValue([actual, pasado]);
    core.getTeamAttendanceGridFromClient.mockImplementation(async (_sb, p) => ({
      team: p.teamId === 't-1' ? actual : pasado,
      grid: attendance,
    }));
    core.getTeamMinutesGridFromClient.mockResolvedValue(null);
    core.getTeamAttendanceGridFromClient.mockClear();
    const sb = {} as SupabaseClient<Database>;

    const out = await loadChildTeamReports(sb, {
      clubId: 'club-1',
      userId: 'u-1',
      playerId: 'hijo',
      period: { mode: 'season', today: '2026-12-10' },
    });

    const ranges = core.getTeamAttendanceGridFromClient.mock.calls.map(([, p]) => [
      p.teamId,
      p.range,
    ]);
    expect(ranges).toEqual([
      ['t-1', { from: '2026-08-01', to: '2026-12-10' }],
      ['t-0', { from: '2025-08-01', to: '2026-07-31' }],
    ]);
    expect(out[0]?.attendance).toEqual({
      entries: [],
      total: '1/2',
      months: [{ month: '2026-11', mark: '1/2' }],
    });
  });
});
