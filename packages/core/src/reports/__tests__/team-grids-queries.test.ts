import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../supabase/types';
import {
  getTeamAttendanceGridFromClient,
  getTeamMinutesGridFromClient,
  listReportTeamsFromClient,
  resolveTeamReportViewerFromClient,
} from '../team-grids-queries';

/**
 * Cliente falso que APUNTA cada consulta (tabla, select y filtros) y aplica los
 * filtros `eq` / `in` a las filas: así el test afirma sobre lo que se PIDE, no solo
 * sobre lo que vuelve.
 */
type Call = { table: string; select: string; filters: [string, string, unknown][] };

function makeClient(tables: Record<string, Record<string, unknown>[]>) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const call: Call = { table, select: '', filters: [] };
    calls.push(call);
    const builder: Record<string, unknown> = {};
    const chain = (op: string) => (col: string, val?: unknown) => {
      call.filters.push([op, col, val]);
      return builder;
    };
    for (const op of ['eq', 'is', 'or', 'gte', 'lte', 'lt', 'in', 'order', 'limit']) {
      builder[op] = chain(op);
    }
    builder.select = (s: string) => {
      call.select = s;
      return builder;
    };
    const rows = () =>
      (tables[table] ?? []).filter((r) =>
        call.filters.every(([op, col, val]) => {
          if (col.includes('.') || !(col in r)) return true;
          if (op === 'eq') return r[col] === val;
          if (op === 'in') return (val as unknown[]).includes(r[col]);
          if (op === 'is') return r[col] === val;
          if (op === 'gte') return Date.parse(String(r[col])) >= Date.parse(String(val));
          if (op === 'lt') return Date.parse(String(r[col])) < Date.parse(String(val));
          return true;
        }),
      );
    builder.maybeSingle = () => Promise.resolve({ data: rows()[0] ?? null });
    builder.then = (resolve: (v: { data: unknown[] }) => unknown) => resolve({ data: rows() });
    return builder;
  };
  return { client: { from } as unknown as SupabaseClient<Database>, calls };
}

const NOW = Date.parse('2026-12-10T12:00:00Z');
const range = { from: '2026-11-01', to: '2026-11-30' };

const roster = ['hijo', 'compi'].map((player_id, i) => ({
  team_id: 't-1',
  player_id,
  joined_at: '2026-08-01',
  left_at: null,
  dorsal_in_team: i + 1,
  players: { first_name: player_id, last_name: null },
}));

const base = {
  teams: [{ id: 't-1', club_id: 'club-1', name: 'Alevín A', season: '2026-27' }],
  team_members: roster,
  player_accounts: [{ player_id: 'hijo', players: { club_id: 'club-1' } }],
};

const familia = {
  clubId: 'club-1',
  role: 'jugador' as const,
  userId: 'u-fam',
  teamId: 't-1',
  range,
  nowMs: NOW,
};
const director = { ...familia, role: 'director' as const, userId: 'u-dir' };

const filtrosPorJugador = (calls: Call[], table: string) =>
  calls
    .filter((c) => c.table === table)
    .map((c) => c.filters.find(([op, col]) => op === 'in' && col === 'player_id')?.[2]);

describe('getTeamAttendanceGridFromClient', () => {
  const tables = {
    ...base,
    events: [
      {
        id: 'e1',
        team_id: 't-1',
        type: 'training',
        starts_at: '2026-11-03T17:00:00Z',
        title: 'Entreno',
      },
      {
        id: 'e2',
        team_id: 't-1',
        type: 'training',
        starts_at: '2026-11-05T17:00:00Z',
        title: 'Entreno',
      },
    ],
    training_attendance: [
      { event_id: 'e1', player_id: 'hijo', code: 'presente' },
      { event_id: 'e2', player_id: 'hijo', code: 'lesionado' },
      { event_id: 'e1', player_id: 'compi', code: 'enfermo' },
    ],
  };

  it('la familia: solo la fila de su hijo, y las consultas piden solo a su hijo', async () => {
    const { client, calls } = makeClient(tables);
    const out = await getTeamAttendanceGridFromClient(client, familia);
    expect(out?.grid.rows.map((r) => r.player.playerId)).toEqual(['hijo']);
    expect(out?.grid.rows[0]).toMatchObject({
      attended: 1,
      marked: 2,
      cells: ['attended', 'missed'],
    });
    expect(filtrosPorJugador(calls, 'team_members')).toEqual([['hijo']]);
    expect(filtrosPorJugador(calls, 'training_attendance')).toEqual([['hijo']]);
  });

  it('el director: el equipo entero, sin recorte por jugador', async () => {
    const { client, calls } = makeClient(tables);
    const out = await getTeamAttendanceGridFromClient(client, director);
    expect(out?.grid.rows.map((r) => r.player.playerId)).toEqual(['hijo', 'compi']);
    expect(filtrosPorJugador(calls, 'training_attendance')).toEqual([undefined]);
  });

  it('a la asistencia solo se le pide event_id, player_id y code: ni notes ni nada más', async () => {
    const { client, calls } = makeClient(tables);
    await getTeamAttendanceGridFromClient(client, director);
    const selects = calls.filter((c) => c.table === 'training_attendance').map((c) => c.select);
    expect(selects).toEqual(['event_id, player_id, code']);
  });

  it('entrenos: del equipo, sin cancelar, aprobados y dentro del rango (que no pasa de ahora)', async () => {
    const { client, calls } = makeClient(tables);
    await getTeamAttendanceGridFromClient(client, director);
    const ev = calls.find((c) => c.table === 'events')!;
    expect(ev.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'team_id', 't-1'],
        ['eq', 'type', 'training'],
        ['is', 'cancelled_at', null],
        ['or', 'approval_status.is.null,approval_status.eq.approved', undefined],
        ['gte', 'starts_at', '2026-10-31T23:00:00.000Z'],
        ['lt', 'starts_at', '2026-11-30T23:00:00.000Z'],
      ]),
    );
  });

  const conEntrenadorEn = (teamId: string) => ({
    ...tables,
    team_staff: [
      {
        team_id: teamId,
        teams: { season: '2026-27' },
        memberships: { profile_id: 'u-ent', club_id: 'club-1' },
      },
    ],
    seasons: [{ club_id: 'club-1', label: '2026-27', status: 'active' }],
  });
  const entrenador = { ...director, role: 'entrenador_principal' as const, userId: 'u-ent' };

  it('el entrenador de SU equipo ve el equipo entero', async () => {
    const { client } = makeClient(conEntrenadorEn('t-1'));
    const out = await getTeamAttendanceGridFromClient(client, entrenador);
    expect(out?.grid.rows.map((r) => r.player.playerId)).toEqual(['hijo', 'compi']);
  });

  it('un entrenador de OTRO equipo no ve nada y no se lee la asistencia', async () => {
    const { client, calls } = makeClient(conEntrenadorEn('t-otro'));
    const out = await getTeamAttendanceGridFromClient(client, entrenador);
    expect(out).toBeNull();
    expect(calls.some((c) => c.table === 'training_attendance')).toBe(false);
  });

  it('una cuenta sin jugadores en el club no ve nada', async () => {
    const { client } = makeClient({ ...tables, player_accounts: [] });
    expect(await getTeamAttendanceGridFromClient(client, familia)).toBeNull();
  });

  it('un rango imposible no lee nada', async () => {
    const { client, calls } = makeClient(tables);
    const out = await getTeamAttendanceGridFromClient(client, {
      ...director,
      range: { from: '2026-11-30', to: '2026-11-01' },
    });
    expect(out).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe('getTeamMinutesGridFromClient', () => {
  const tables = {
    ...base,
    events: [
      // Partido normal cerrado.
      {
        id: 'p1',
        team_id: 't-1',
        type: 'match',
        starts_at: '2026-11-07T10:00:00Z',
        title: 'J1',
        opponent_name: 'Rival',
        tournament_id: null,
      },
      // Partido sin cerrar: fuera.
      {
        id: 'p2',
        team_id: 't-1',
        type: 'friendly',
        starts_at: '2026-11-14T10:00:00Z',
        title: 'Amistoso',
        opponent_name: 'Otro',
        tournament_id: null,
      },
      // Cabecera de torneo (cerrada) con un partido cerrado.
      {
        id: 'tor',
        team_id: 't-1',
        type: 'tournament',
        starts_at: '2026-11-21T09:00:00Z',
        title: 'Torneo',
        opponent_name: null,
        tournament_id: null,
      },
      {
        id: 'r1',
        team_id: 't-1',
        type: 'match',
        starts_at: '2026-11-21T09:00:00Z',
        title: 'Torneo · R1',
        opponent_name: 'Rival 3',
        tournament_id: 'tor',
      },
    ],
    match_state: [
      { event_id: 'p1', status: 'closed' },
      { event_id: 'p2', status: 'live' },
      { event_id: 'tor', status: 'closed' },
      { event_id: 'r1', status: 'closed' },
    ],
    match_player_stats: [
      { event_id: 'p1', player_id: 'hijo', minutes_played: 50 },
      { event_id: 'p1', player_id: 'compi', minutes_played: 30 },
    ],
    callup_decisions: [{ event_id: 'tor', player_id: 'hijo', decision: 'discarded' }],
  };

  it('columnas: solo partidos cerrados y sin la cabecera del torneo', async () => {
    const { client } = makeClient(tables);
    const out = await getTeamMinutesGridFromClient(client, director);
    expect(out?.grid.columns.map((c) => c.eventId)).toEqual(['p1', 'r1']);
  });

  it('staff: minutos, «0» y «—» (el descarte del torneo, leído en la cabecera)', async () => {
    const { client, calls } = makeClient(tables);
    const out = await getTeamMinutesGridFromClient(client, director);
    const fila = (id: string) => out!.grid.rows.find((r) => r.player.playerId === id)!;
    expect(fila('hijo').cells).toEqual([{ kind: 'played', minutes: 50 }, { kind: 'not_called' }]);
    expect(fila('compi').cells).toEqual([{ kind: 'played', minutes: 30 }, { kind: 'unused' }]);
    const dec = calls.find((c) => c.table === 'callup_decisions')!;
    expect(dec.filters).toContainEqual(['in', 'event_id', ['p1', 'tor']]);
    expect(dec.filters).toContainEqual(['eq', 'decision', 'discarded']);
  });

  it('la familia: solo su hijo, y las consultas piden solo a su hijo', async () => {
    const { client, calls } = makeClient(tables);
    const out = await getTeamMinutesGridFromClient(client, familia);
    expect(out?.grid.rows.map((r) => r.player.playerId)).toEqual(['hijo']);
    expect(out?.grid.rows[0]!.totalMinutes).toBe(50);
    expect(filtrosPorJugador(calls, 'team_members')).toEqual([['hijo']]);
    expect(filtrosPorJugador(calls, 'match_player_stats')).toEqual([['hijo']]);
    expect(filtrosPorJugador(calls, 'callup_decisions')).toEqual([['hijo']]);
  });

  // Decisión de Jose, 18-12-2026: un partido cerrado es un partido jugado. El caso
  // real: dos partidos del 19-12 jugados y cerrados el 18-12, y el informe de
  // diciembre del 18 no enseñaba nada.
  describe('un partido cerrado con fecha posterior a hoy', () => {
    const ahora = Date.parse('2026-12-18T17:40:00Z');
    const conAdelantado = {
      ...tables,
      events: [
        ...tables.events,
        {
          id: 'adelantado',
          team_id: 't-1',
          type: 'friendly',
          starts_at: '2026-12-19T17:00:00Z',
          title: 'Amistoso',
          opponent_name: null,
          tournament_id: null,
        },
        {
          id: 'futuro-sin-jugar',
          team_id: 't-1',
          type: 'match',
          starts_at: '2026-12-20T10:00:00Z',
          title: 'J9',
          opponent_name: null,
          tournament_id: null,
        },
      ],
      match_state: [
        ...tables.match_state,
        { event_id: 'adelantado', status: 'closed' },
        { event_id: 'futuro-sin-jugar', status: 'not_started' },
      ],
      match_player_stats: [
        ...tables.match_player_stats,
        { event_id: 'adelantado', player_id: 'hijo', minutes_played: 40 },
      ],
    };
    const diciembre = {
      ...director,
      nowMs: ahora,
      range: { from: '2026-12-01', to: '2026-12-18' },
    };

    it('el rango llega hasta hoy: cuenta, y la consulta no pone límite superior', async () => {
      const { client, calls } = makeClient(conAdelantado);
      const out = await getTeamMinutesGridFromClient(client, diciembre);
      expect(out?.grid.columns.map((c) => c.eventId)).toEqual(['adelantado']);
      const fila = out!.grid.rows.find((r) => r.player.playerId === 'hijo')!;
      expect(fila.cells).toEqual([{ kind: 'played', minutes: 40 }]);
      const ev = calls.find((c) => c.table === 'events' && c.select.includes('opponent_name'))!;
      expect(ev.filters).toContainEqual(['gte', 'starts_at', '2026-11-30T23:00:00.000Z']);
      expect(ev.filters.some(([op]) => op === 'lt')).toBe(false);
    });

    it('el rango termina antes de hoy: se respeta su fin', async () => {
      const { client, calls } = makeClient(conAdelantado);
      const out = await getTeamMinutesGridFromClient(client, {
        ...director,
        nowMs: ahora,
        range: { from: '2026-12-01', to: '2026-12-17' },
      });
      expect(out?.grid.columns).toEqual([]);
      const ev = calls.find((c) => c.table === 'events' && c.select.includes('opponent_name'))!;
      expect(ev.filters).toContainEqual(['lt', 'starts_at', '2026-12-17T23:00:00.000Z']);
    });
  });

  it('un rango imposible no lee nada', async () => {
    const { client, calls } = makeClient(tables);
    const out = await getTeamMinutesGridFromClient(client, {
      ...director,
      range: { from: '2026-11-30', to: '2026-11-01' },
    });
    expect(out).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe('listReportTeamsFromClient', () => {
  const tables = {
    seasons: [
      { club_id: 'club-1', label: '2025-26', status: 'closed' },
      { club_id: 'club-1', label: '2026-27', status: 'active' },
    ],
    teams: [
      { id: 't-b', club_id: 'club-1', name: 'Benjamín A', season: '2026-27' },
      { id: 't-a', club_id: 'club-1', name: 'Alevín A', season: '2026-27' },
      { id: 't-viejo', club_id: 'club-1', name: 'Alevín A', season: '2025-26' },
      { id: 't-ajeno', club_id: 'club-2', name: 'Alevín A', season: '2026-27' },
    ],
    team_members: [
      { team_id: 't-viejo', player_id: 'hijo', left_at: '2026-06-30' },
      // Cambió de equipo dentro de la temporada: ya no está en el A.
      { team_id: 't-a', player_id: 'hijo', left_at: '2026-10-01' },
      { team_id: 't-b', player_id: 'hijo', left_at: null },
      { team_id: 't-a', player_id: 'compi', left_at: null },
    ],
    player_accounts: [{ player_id: 'hijo', players: { club_id: 'club-1' } }],
    team_staff: [
      {
        team_id: 't-a',
        teams: { season: '2026-27' },
        memberships: { profile_id: 'u-ent', club_id: 'club-1' },
      },
    ],
  };
  const quien = (role: 'director' | 'entrenador_principal' | 'jugador', userId: string) => ({
    clubId: 'club-1',
    role,
    userId,
  });
  const ids = (teams: { id: string }[]) => teams.map((t) => t.id);

  it('el director: los equipos del club en la temporada activa, por nombre', async () => {
    const { client } = makeClient(tables);
    expect(ids(await listReportTeamsFromClient(client, quien('director', 'u-dir')))).toEqual([
      't-a',
      't-b',
    ]);
  });

  it('el entrenador: solo los suyos', async () => {
    const { client } = makeClient(tables);
    const out = await listReportTeamsFromClient(client, quien('entrenador_principal', 'u-ent'));
    expect(ids(out)).toEqual(['t-a']);
  });

  it('la familia: el equipo en el que está ahora su hijo, y la consulta pide solo a su hijo', async () => {
    const { client, calls } = makeClient(tables);
    const out = await listReportTeamsFromClient(client, quien('jugador', 'u-fam'));
    expect(ids(out)).toEqual(['t-b']);
    expect(filtrosPorJugador(calls, 'team_members')).toEqual([['hijo']]);
  });

  it('un entrenador sin equipos: ninguno, y no se leen equipos', async () => {
    const { client, calls } = makeClient({ ...tables, team_staff: [] });
    const out = await listReportTeamsFromClient(client, quien('entrenador_principal', 'u-ent'));
    expect(out).toEqual([]);
    expect(calls.some((c) => c.table === 'teams')).toBe(false);
  });

  it('una cuenta sin jugadores en el club: ninguno, y no se leen equipos', async () => {
    const { client, calls } = makeClient({ ...tables, player_accounts: [] });
    expect(await listReportTeamsFromClient(client, quien('jugador', 'u-fam'))).toEqual([]);
    expect(calls.some((c) => c.table === 'teams')).toBe(false);
  });
});

describe('resolveTeamReportViewerFromClient (token de la app, sin club activo)', () => {
  const tables = {
    teams: [{ id: 't-1', club_id: 'club-1' }],
    memberships: [
      { profile_id: 'u-fam', club_id: 'club-2', role: 'director', left_at: null },
      { profile_id: 'u-fam', club_id: 'club-1', role: 'jugador', left_at: null },
      { profile_id: 'u-ex', club_id: 'club-1', role: 'jugador', left_at: '2026-09-01' },
      { profile_id: 'u-otro', club_id: 'club-2', role: 'director', left_at: null },
    ],
  };

  it('el club sale del EQUIPO y el rol, de la membresía viva en ese club', async () => {
    const { client } = makeClient(tables);
    expect(
      await resolveTeamReportViewerFromClient(client, { teamId: 't-1', userId: 'u-fam' }),
    ).toEqual({ clubId: 'club-1', role: 'jugador' });
  });

  it('una membresía que ya se cerró no cuenta', async () => {
    const { client } = makeClient(tables);
    expect(
      await resolveTeamReportViewerFromClient(client, { teamId: 't-1', userId: 'u-ex' }),
    ).toBeNull();
  });

  it('ser de OTRO club no da rol en este', async () => {
    const { client } = makeClient(tables);
    expect(
      await resolveTeamReportViewerFromClient(client, { teamId: 't-1', userId: 'u-otro' }),
    ).toBeNull();
  });

  it('un equipo que no ve (o no existe) → null, sin mirar membresías', async () => {
    const { client, calls } = makeClient(tables);
    expect(
      await resolveTeamReportViewerFromClient(client, { teamId: 't-x', userId: 'u-fam' }),
    ).toBeNull();
    expect(calls.map((c) => c.table)).toEqual(['teams']);
  });
});
