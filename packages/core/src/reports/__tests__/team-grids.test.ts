import { describe, expect, it } from 'vitest';
import { ATTENDANCE_CODES, type AttendanceCode } from '../../schemas/attendance';
import {
  buildAttendanceGrid,
  buildMinutesGrid,
  isValidReportRange,
  madridDateOf,
  sortGridPlayers,
  type GridPlayer,
} from '../team-grids';
import { minutesRangeBounds, reportRangeBounds } from '../team-grids-queries';

const ana: GridPlayer = { playerId: 'ana', firstName: 'Ana', lastName: 'Ruiz', dorsal: 7 };
const bea: GridPlayer = { playerId: 'bea', firstName: 'Bea', lastName: 'Gil', dorsal: 3 };
const ceo: GridPlayer = { playerId: 'ceo', firstName: 'Ceo', lastName: null, dorsal: null };

const desdeSiempre = (player_id: string) => ({
  player_id,
  joined_at: '2026-08-01',
  left_at: null,
});

const t1 = { id: 't1', starts_at: '2026-11-02T17:00:00Z', title: 'Entreno' };
const t2 = { id: 't2', starts_at: '2026-11-04T17:00:00Z', title: 'Entreno' };
const t3 = { id: 't3', starts_at: '2026-11-06T17:00:00Z', title: 'Entreno' };

describe('buildAttendanceGrid', () => {
  it('fue = presente o diferenciado; el resto de códigos es «no fue»', () => {
    const codes: AttendanceCode[] = ['presente', 'entreno_diferenciado', 'lesionado'];
    const grid = buildAttendanceGrid({
      trainings: [t1, t2, t3],
      players: [ana],
      memberships: [desdeSiempre('ana')],
      marks: codes.map((code, i) => ({ event_id: `t${i + 1}`, player_id: 'ana', code })),
    });
    expect(grid.rows[0]).toMatchObject({
      attended: 2,
      marked: 3,
      cells: ['attended', 'attended', 'missed'],
    });
  });

  it('cada código cae en su lado: solo presente y diferenciado cuentan como «fue»', () => {
    const trainings = ATTENDANCE_CODES.map((_, i) => ({
      id: `e${i}`,
      starts_at: `2026-11-${String(i + 10).padStart(2, '0')}T17:00:00Z`,
      title: 'Entreno',
    }));
    const grid = buildAttendanceGrid({
      trainings,
      players: [ana],
      memberships: [desdeSiempre('ana')],
      marks: ATTENDANCE_CODES.map((code, i) => ({ event_id: `e${i}`, player_id: 'ana', code })),
    });
    const fue = ATTENDANCE_CODES.filter((_, i) => grid.rows[0]!.cells[i] === 'attended');
    expect(fue).toEqual(['presente', 'entreno_diferenciado']);
    expect(grid.rows[0]).toMatchObject({ attended: 2, marked: 10 });
  });

  it('NUNCA sale el código: ni uno de los 10 aparece en la cuadrícula', () => {
    const trainings = ATTENDANCE_CODES.map((_, i) => ({
      id: `e${i}`,
      starts_at: `2026-11-${String(i + 10).padStart(2, '0')}T17:00:00Z`,
      title: 'Entreno',
    }));
    const grid = buildAttendanceGrid({
      trainings,
      players: [ana],
      memberships: [desdeSiempre('ana')],
      marks: ATTENDANCE_CODES.map((code, i) => ({ event_id: `e${i}`, player_id: 'ana', code })),
    });
    const texto = JSON.stringify(grid);
    // Ancla positiva: la cuadrícula lleva las 10 celdas.
    expect(grid.rows[0]!.cells).toHaveLength(10);
    for (const code of ATTENDANCE_CODES) expect(texto).not.toContain(code);
  });

  it('sin lista para ese jugador → celda vacía que no cuenta en el total', () => {
    const grid = buildAttendanceGrid({
      trainings: [t1, t2],
      players: [ana],
      memberships: [desdeSiempre('ana')],
      marks: [{ event_id: 't1', player_id: 'ana', code: 'presente' }],
    });
    expect(grid.rows[0]).toMatchObject({ attended: 1, marked: 1, cells: ['attended', 'no_mark'] });
  });

  it('fuera del equipo en esa fecha → vacía, aunque hubiera una marca', () => {
    const grid = buildAttendanceGrid({
      trainings: [t1, t2, t3],
      players: [ana],
      // Se fue el 03 y volvió el 05.
      memberships: [
        { player_id: 'ana', joined_at: '2026-08-01', left_at: '2026-11-03' },
        { player_id: 'ana', joined_at: '2026-11-05', left_at: null },
      ],
      marks: [
        { event_id: 't1', player_id: 'ana', code: 'presente' },
        { event_id: 't2', player_id: 'ana', code: 'presente' },
        { event_id: 't3', player_id: 'ana', code: 'ausente' },
      ],
    });
    expect(grid.rows[0]).toMatchObject({
      attended: 1,
      marked: 2,
      cells: ['attended', 'not_in_team', 'missed'],
    });
  });

  it('la fila del hijo es la misma con las marcas de todos que con solo las suyas', () => {
    const base = {
      trainings: [t1, t2],
      memberships: [desdeSiempre('ana'), desdeSiempre('bea')],
    };
    const todas = [
      { event_id: 't1', player_id: 'ana', code: 'presente' as const },
      { event_id: 't1', player_id: 'bea', code: 'enfermo' as const },
      { event_id: 't2', player_id: 'bea', code: 'presente' as const },
    ];
    const staff = buildAttendanceGrid({ ...base, players: [ana, bea], marks: todas });
    const familia = buildAttendanceGrid({
      ...base,
      players: [ana],
      marks: todas.filter((m) => m.player_id === 'ana'),
    });
    expect(familia.rows).toHaveLength(1);
    expect(familia.rows[0]).toEqual(staff.rows.find((r) => r.player.playerId === 'ana'));
  });

  it('columnas por fecha y con la fecha de Madrid', () => {
    const grid = buildAttendanceGrid({
      // 23:30 UTC del 3 = 00:30 del 4 en Madrid.
      trainings: [t3, { id: 'tarde', starts_at: '2026-11-03T23:30:00Z', title: 'Entreno' }, t1],
      players: [],
      memberships: [],
      marks: [],
    });
    expect(grid.columns.map((c) => [c.eventId, c.date])).toEqual([
      ['t1', '2026-11-02'],
      ['tarde', '2026-11-04'],
      ['t3', '2026-11-06'],
    ]);
  });
});

describe('buildMinutesGrid', () => {
  const m = (id: string, day: string, tournament_id: string | null = null) => ({
    id,
    starts_at: `2026-11-${day}T10:00:00Z`,
    title: 'Partido',
    opponent_name: 'Rival',
    tournament_id,
  });

  it('minutos si jugó, «0» si convocado sin jugar, «—» si no convocado', () => {
    const grid = buildMinutesGrid({
      matches: [m('p1', '07'), m('p2', '14'), m('p3', '21')],
      players: [ana],
      memberships: [desdeSiempre('ana')],
      stats: [{ event_id: 'p1', player_id: 'ana', minutes_played: 60 }],
      discarded: [{ event_id: 'p3', player_id: 'ana' }],
    });
    expect(grid.rows[0]!.cells).toEqual([
      { kind: 'played', minutes: 60 },
      { kind: 'unused' },
      { kind: 'not_called' },
    ]);
    expect(grid.rows[0]!.totalMinutes).toBe(60);
  });

  it('el total suma los minutos de todos los partidos', () => {
    const grid = buildMinutesGrid({
      matches: [m('p1', '07'), m('p2', '14')],
      players: [ana],
      memberships: [desdeSiempre('ana')],
      stats: [
        { event_id: 'p1', player_id: 'ana', minutes_played: 60 },
        { event_id: 'p2', player_id: 'ana', minutes_played: 25 },
      ],
      discarded: [],
    });
    expect(grid.rows[0]!.totalMinutes).toBe(85);
  });

  it('un partido de torneo mira el descarte en la CABECERA', () => {
    const grid = buildMinutesGrid({
      matches: [m('r1', '07', 'torneo'), m('r2', '07', 'torneo')],
      players: [ana, bea],
      memberships: [desdeSiempre('ana'), desdeSiempre('bea')],
      stats: [],
      discarded: [{ event_id: 'torneo', player_id: 'ana' }],
    });
    const ana_ = grid.rows.find((r) => r.player.playerId === 'ana')!;
    const bea_ = grid.rows.find((r) => r.player.playerId === 'bea')!;
    expect(ana_.cells).toEqual([{ kind: 'not_called' }, { kind: 'not_called' }]);
    expect(bea_.cells).toEqual([{ kind: 'unused' }, { kind: 'unused' }]);
  });

  it('un descarte en el propio partido de torneo no cuenta: la convocatoria es la de la cabecera', () => {
    const grid = buildMinutesGrid({
      matches: [m('r1', '07', 'torneo')],
      players: [ana],
      memberships: [desdeSiempre('ana')],
      stats: [],
      discarded: [{ event_id: 'r1', player_id: 'ana' }],
    });
    expect(grid.rows[0]!.cells).toEqual([{ kind: 'unused' }]);
  });

  it('fuera del equipo en esa fecha → ni «0» ni «—»', () => {
    const grid = buildMinutesGrid({
      matches: [m('p1', '07'), m('p2', '21')],
      players: [ana],
      memberships: [{ player_id: 'ana', joined_at: '2026-11-15', left_at: null }],
      stats: [],
      discarded: [],
    });
    expect(grid.rows[0]!.cells).toEqual([{ kind: 'not_in_team' }, { kind: 'unused' }]);
  });

  it('si hay minutos registrados manda el dato, aunque figure como descartado', () => {
    const grid = buildMinutesGrid({
      matches: [m('p1', '07')],
      players: [ana],
      memberships: [desdeSiempre('ana')],
      stats: [{ event_id: 'p1', player_id: 'ana', minutes_played: 10 }],
      discarded: [{ event_id: 'p1', player_id: 'ana' }],
    });
    expect(grid.rows[0]!.cells).toEqual([{ kind: 'played', minutes: 10 }]);
  });
});

describe('orden y rango', () => {
  it('dorsal ascendente, los que no tienen al final', () => {
    expect(sortGridPlayers([ceo, ana, bea]).map((p) => p.playerId)).toEqual(['bea', 'ana', 'ceo']);
  });

  it('rango válido: fechas reales y desde <= hasta', () => {
    expect(isValidReportRange({ from: '2026-11-01', to: '2026-11-30' })).toBe(true);
    expect(isValidReportRange({ from: '2026-11-01', to: '2026-11-01' })).toBe(true);
    expect(isValidReportRange({ from: '2026-11-30', to: '2026-11-01' })).toBe(false);
    expect(isValidReportRange({ from: '2026-02-30', to: '2026-03-01' })).toBe(false);
    expect(isValidReportRange({ from: '2026-1-01', to: '2026-03-01' })).toBe(false);
  });

  it('los límites del rango son la medianoche de Madrid, en invierno y en verano', () => {
    const lejos = Date.parse('2030-01-01T00:00:00Z');
    expect(reportRangeBounds({ from: '2026-12-01', to: '2026-12-31' }, lejos)).toEqual({
      fromIso: '2026-11-30T23:00:00.000Z',
      toIso: '2026-12-31T23:00:00.000Z',
    });
    expect(reportRangeBounds({ from: '2026-07-01', to: '2026-07-31' }, lejos)).toEqual({
      fromIso: '2026-06-30T22:00:00.000Z',
      toIso: '2026-07-31T22:00:00.000Z',
    });
  });

  it('el final del rango no pasa de ahora', () => {
    const ahora = Date.parse('2026-12-10T12:00:00Z');
    expect(reportRangeBounds({ from: '2026-12-01', to: '2026-12-31' }, ahora).toIso).toBe(
      '2026-12-10T12:00:00.000Z',
    );
  });

  it('minutos: si el rango llega hasta hoy no hay límite superior; si no, su fin', () => {
    // 18-12 a las 23:30 de Madrid (22:30 UTC): «hoy» es el 18 en Madrid.
    const ahora = Date.parse('2026-12-18T22:30:00Z');
    expect(minutesRangeBounds({ from: '2026-12-01', to: '2026-12-18' }, ahora)).toEqual({
      fromIso: '2026-11-30T23:00:00.000Z',
      toIso: null,
    });
    expect(minutesRangeBounds({ from: '2026-12-01', to: '2026-12-17' }, ahora)).toEqual({
      fromIso: '2026-11-30T23:00:00.000Z',
      toIso: '2026-12-17T23:00:00.000Z',
    });
    // A las 23:30 UTC ya es el 19 en Madrid: un rango que acaba el 18 ya es pasado.
    const ya19 = Date.parse('2026-12-18T23:30:00Z');
    expect(minutesRangeBounds({ from: '2026-12-01', to: '2026-12-18' }, ya19).toIso).toBe(
      '2026-12-18T23:00:00.000Z',
    );
  });

  it('madridDateOf da la fecha civil de Madrid', () => {
    expect(madridDateOf('2026-11-03T23:30:00Z')).toBe('2026-11-04');
  });
});
