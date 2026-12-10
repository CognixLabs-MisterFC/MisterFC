import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AttendanceGrid, Database, GridColumn, MinutesGrid } from '@misterfc/core';
import { loadTeamGridView, teamGridView } from './cuadriculas-equipo';

const core = vi.hoisted(() => ({
  getTeamAttendanceGridFromClient: vi.fn(),
  getTeamMinutesGridFromClient: vi.fn(),
  getTeamGridHeaderFromClient: vi.fn(),
}));
vi.mock('@misterfc/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@misterfc/core')>()),
  ...core,
}));

const col = (eventId: string, date: string): GridColumn => ({
  eventId,
  startsAt: `${date}T17:00:00Z`,
  date,
  title: 'Partido',
  opponentName: 'Rival',
});
const columns = [col('e1', '2026-11-07'), col('e2', '2026-11-14')];

const attendance: AttendanceGrid = {
  columns,
  rows: [
    {
      player: { playerId: 'p7', firstName: 'Hugo', lastName: 'Pérez', dorsal: 7 },
      attended: 1,
      marked: 2,
      cells: ['attended', 'missed'],
    },
    {
      player: { playerId: 'px', firstName: 'Leo', lastName: null, dorsal: null },
      attended: 0,
      marked: 0,
      cells: ['not_in_team', 'no_mark'],
    },
  ],
};

const minutes: MinutesGrid = {
  columns,
  rows: [
    {
      player: { playerId: 'p7', firstName: 'Hugo', lastName: 'Pérez', dorsal: 7 },
      totalMinutes: 55,
      cells: [{ kind: 'played', minutes: 55 }, { kind: 'unused' }],
    },
  ],
};

describe('teamGridView', () => {
  it('asistencia: cada jugador con dorsal, nombre, total «fue/con lista» y su detalle', () => {
    const view = teamGridView({ kind: 'asistencia', grid: attendance });
    expect(view.noEvents).toBe(false);
    expect(view.players.map((p) => [p.playerId, p.label, p.list.total])).toEqual([
      ['p7', '7. Pérez, Hugo', '1/2'],
      ['px', 'Leo', '0/0'],
    ]);
    expect(view.players[0]?.list.entries.map((e) => e.mark)).toEqual(['✓', '✗']);
    // La fecha en la que no estaba en el equipo no sale en su detalle.
    expect(view.players[1]?.list.entries.map((e) => e.column.eventId)).toEqual(['e2']);
  });

  it('minutos: total en minutos y el texto de core en el detalle («0» sin jugar)', () => {
    const view = teamGridView({ kind: 'minutos', grid: minutes });
    expect(view.players.map((p) => [p.label, p.list.total])).toEqual([['7. Pérez, Hugo', '55']]);
    expect(view.players[0]?.list.entries.map((e) => e.mark)).toEqual(['55', '0']);
  });

  it('sin eventos en el mes: noEvents, aunque haya jugadores', () => {
    const view = teamGridView({ kind: 'asistencia', grid: { ...attendance, columns: [] } });
    expect(view.noEvents).toBe(true);
    expect(view.players).toHaveLength(2);
  });
});

describe('teamGridView por meses (temporada)', () => {
  it('cada jugador con su total y un mes por línea; un mes sin nada que decir no sale', () => {
    const grid: AttendanceGrid = {
      columns: [col('a', '2026-09-03'), col('b', '2026-10-01'), col('c', '2026-10-08')],
      rows: [
        {
          player: { playerId: 'p7', firstName: 'Hugo', lastName: 'Pérez', dorsal: 7 },
          attended: 2,
          marked: 2,
          cells: ['no_mark', 'attended', 'attended'],
        },
      ],
    };
    expect(teamGridView({ kind: 'asistencia', grid }, true).players[0]?.list).toEqual({
      entries: [],
      total: '2/2',
      months: [{ month: '2026-10', mark: '2/2' }],
    });
  });

  it('minutos: la suma del mes; «—» si no lo convocaron', () => {
    const grid: MinutesGrid = {
      columns: [col('a', '2026-09-03'), col('b', '2026-10-01'), col('c', '2026-10-08')],
      rows: [
        {
          player: { playerId: 'p7', firstName: 'Hugo', lastName: 'Pérez', dorsal: 7 },
          totalMinutes: 70,
          cells: [
            { kind: 'not_called' },
            { kind: 'played', minutes: 30 },
            { kind: 'played', minutes: 40 },
          ],
        },
      ],
    };
    expect(teamGridView({ kind: 'minutos', grid }, true).players[0]?.list).toEqual({
      entries: [],
      total: '70',
      months: [
        { month: '2026-09', mark: '—' },
        { month: '2026-10', mark: '70' },
      ],
    });
  });
});

describe('loadTeamGridView', () => {
  const sb = {} as SupabaseClient<Database>;
  const range = { from: '2026-11-01', to: '2026-11-30' };
  const base = { clubId: 'club-1', userId: 'u-1', teamId: 't-1' };
  const month = { mode: 'month' as const, range };

  beforeEach(() => {
    core.getTeamAttendanceGridFromClient.mockReset();
    core.getTeamMinutesGridFromClient.mockReset();
    core.getTeamGridHeaderFromClient.mockReset();
  });

  it('pide a core con el rol REAL del club (no el `jugador` fijo de familia)', async () => {
    core.getTeamAttendanceGridFromClient.mockResolvedValue({ team: {}, grid: attendance });
    const view = await loadTeamGridView(sb, {
      ...base,
      role: 'entrenador_principal',
      kind: 'asistencia',
      period: month,
    });
    expect(core.getTeamAttendanceGridFromClient).toHaveBeenCalledWith(sb, {
      ...base,
      role: 'entrenador_principal',
      range,
    });
    expect(core.getTeamGridHeaderFromClient).not.toHaveBeenCalled();
    expect(core.getTeamMinutesGridFromClient).not.toHaveBeenCalled();
    expect(view?.players).toHaveLength(2);
  });

  it('minutos va a la cuadrícula de minutos', async () => {
    core.getTeamMinutesGridFromClient.mockResolvedValue({ team: {}, grid: minutes });
    const view = await loadTeamGridView(sb, {
      ...base,
      role: 'director',
      kind: 'minutos',
      period: month,
    });
    expect(core.getTeamMinutesGridFromClient).toHaveBeenCalledWith(sb, {
      ...base,
      role: 'director',
      range,
    });
    expect(core.getTeamAttendanceGridFromClient).not.toHaveBeenCalled();
    expect(view?.players[0]?.list.total).toBe('55');
  });

  it('un equipo que core no deja ver → null', async () => {
    core.getTeamAttendanceGridFromClient.mockResolvedValue(null);
    expect(
      await loadTeamGridView(sb, {
        ...base,
        role: 'entrenador_principal',
        kind: 'asistencia',
        period: month,
      }),
    ).toBeNull();
  });

  it('temporada: el rango sale de la temporada del EQUIPO y el detalle va por mes', async () => {
    core.getTeamGridHeaderFromClient.mockResolvedValue({
      id: 't-1',
      name: 'Alevín A',
      season: '2025-26',
    });
    core.getTeamAttendanceGridFromClient.mockResolvedValue({ team: {}, grid: attendance });
    const view = await loadTeamGridView(sb, {
      ...base,
      role: 'director',
      kind: 'asistencia',
      period: { mode: 'season', today: '2026-12-10' },
    });
    expect(core.getTeamGridHeaderFromClient).toHaveBeenCalledWith(sb, {
      clubId: 'club-1',
      teamId: 't-1',
    });
    expect(core.getTeamAttendanceGridFromClient).toHaveBeenCalledWith(sb, {
      ...base,
      role: 'director',
      range: { from: '2025-08-01', to: '2026-07-31' },
    });
    expect(view?.players[0]?.list).toEqual({
      entries: [],
      total: '1/2',
      months: [{ month: '2026-11', mark: '1/2' }],
    });
  });

  it('temporada de un equipo que no existe en el club → null, sin pedir cuadrícula', async () => {
    core.getTeamGridHeaderFromClient.mockResolvedValue(null);
    expect(
      await loadTeamGridView(sb, {
        ...base,
        role: 'director',
        kind: 'minutos',
        period: { mode: 'season', today: '2026-12-10' },
      }),
    ).toBeNull();
    expect(core.getTeamMinutesGridFromClient).not.toHaveBeenCalled();
  });
});
