import { describe, expect, it } from 'vitest';
import {
  COMPETICION_FILAS_POR_PAGINA,
  leerIndiceDeCompeticionFromClient,
  leerVistaDeEquipoFromClient,
} from '../lecturas';
import { dobleSupabase } from './doble-supabase';

const CLUB = 'club-a';
const SEASON = '2026-27';

function equipo(p: Record<string, unknown>) {
  return {
    id: 't1',
    name: 'Infantil A',
    club_id: CLUB,
    season: SEASON,
    ffcv_team_code: '9001',
    ffcv_season_code: '22',
    ffcv_competition_code: '100',
    ffcv_group_code: '200',
    ...p,
  };
}

const G = { id: 'g1', season_code: '22', competition_code: '100', group_code: '200' };
// Mismos temporada y grupo, OTRA competición: no es el grupo del equipo.
const G_OTRA_COMP = { id: 'g9', season_code: '22', competition_code: '999', group_code: '200' };

function fila(p: Record<string, unknown>) {
  return {
    group_id: 'g1',
    position: 1,
    team_code: '9001',
    team_name: 'Club Uno A',
    played: 1,
    won: 1,
    drawn: 0,
    lost: 0,
    goals_for: 2,
    goals_against: 1,
    points: 3,
    ...p,
  };
}

function partido(p: Record<string, unknown>) {
  return {
    id: 'm1',
    group_id: 'g1',
    acta_code: '7001',
    round: 1,
    match_date: '2026-10-04',
    kickoff_time: null,
    home_team_code: '9001',
    home_team_name: 'Club Uno A',
    away_team_code: '9100',
    away_team_name: 'Rival Uno',
    home_goals: 2,
    away_goals: 1,
    status: 'jugado',
    ...p,
  };
}

describe('leerIndiceDeCompeticionFromClient', () => {
  it('todos los equipos del club en la temporada, vinculados o no, con su posición, puntos y último', async () => {
    const { db, consultas } = dobleSupabase({
      tablas: {
        teams: [
          equipo({}),
          equipo({ id: 't2', name: 'Alevín B', ffcv_team_code: null }),
          equipo({ id: 't3', name: 'Cadete A', ffcv_team_code: '9002', ffcv_group_code: '201' }),
          equipo({ id: 'tx', name: 'De otro club', club_id: 'club-b' }),
          equipo({ id: 'ty', name: 'De otra temporada', season: '2025-26' }),
        ],
        ffcv_groups: [G, G_OTRA_COMP],
        ffcv_group_standings: [
          fila({ position: 2 }),
          fila({ position: 1, team_code: '9100', team_name: 'Rival Uno', points: 6 }),
          fila({ group_id: 'g9', position: 1, team_code: '9001', points: 99 }),
        ],
        ffcv_group_matches: [
          partido({}),
          partido({
            id: 'm9',
            group_id: 'g9',
            match_date: '2026-12-01',
            home_goals: 0,
            away_goals: 9,
          }),
        ],
      },
    });
    const r = await leerIndiceDeCompeticionFromClient(db, { clubId: CLUB, season: SEASON });
    expect(r).toEqual({
      ok: true,
      datos: [
        expect.objectContaining({ teamId: 't2', estado: 'sin_vincular' }),
        expect.objectContaining({ teamId: 't3', estado: 'sin_datos', posicion: null }),
        expect.objectContaining({
          teamId: 't1',
          estado: 'con_datos',
          posicion: 2,
          puntos: 3,
          ultimo: expect.objectContaining({ acta: '7001', signo: 'G' }),
        }),
      ],
    });
    const partidos = consultas.find((c) => c.tabla === 'ffcv_group_matches');
    expect(partidos?.filtros).toEqual(
      expect.arrayContaining([
        'status=jugado',
        'or home_team_code.in.(9002,9001),away_team_code.in.(9002,9001)',
      ]),
    );
  });

  it('sin equipos vinculados no consulta los grupos', async () => {
    const { db, consultas } = dobleSupabase({
      tablas: { teams: [equipo({ ffcv_team_code: null })] },
    });
    const r = await leerIndiceDeCompeticionFromClient(db, { clubId: CLUB, season: SEASON });
    expect(r).toMatchObject({ ok: true, datos: [{ estado: 'sin_vincular' }] });
    expect(consultas.map((c) => c.tabla)).toEqual(['teams']);
  });

  it('lee la clasificación entera aunque pase de una página', async () => {
    const muchas = Array.from({ length: COMPETICION_FILAS_POR_PAGINA + 1 }, (_, i) =>
      fila({ position: i + 1, team_code: String(20000 + i), points: 0 }),
    );
    muchas[COMPETICION_FILAS_POR_PAGINA] = fila({
      position: COMPETICION_FILAS_POR_PAGINA + 1,
      team_code: '9001',
      points: 7,
    });
    const { db, consultas } = dobleSupabase({
      tablas: {
        teams: [equipo({})],
        ffcv_groups: [G],
        ffcv_group_standings: muchas,
        ffcv_group_matches: [],
      },
    });
    const r = await leerIndiceDeCompeticionFromClient(db, { clubId: CLUB, season: SEASON });
    expect(r).toMatchObject({
      ok: true,
      datos: [{ posicion: COMPETICION_FILAS_POR_PAGINA + 1, puntos: 7 }],
    });
    expect(consultas.filter((c) => c.tabla === 'ffcv_group_standings')).toHaveLength(2);
  });

  it.each(['teams', 'ffcv_groups', 'ffcv_group_standings', 'ffcv_group_matches'])(
    'si falla la lectura de %s es un ERROR, no un índice vacío',
    async (tabla) => {
      const { db } = dobleSupabase({
        tablas: {
          teams: [equipo({})],
          ffcv_groups: [G],
          ffcv_group_standings: [fila({})],
          ffcv_group_matches: [],
        },
        errores: { [tabla]: 'caída' },
      });
      const r = await leerIndiceDeCompeticionFromClient(db, { clubId: CLUB, season: SEASON });
      expect(r).toEqual({ ok: false, motivo: 'lectura', detalle: 'caída' });
    },
  );
});

describe('leerVistaDeEquipoFromClient', () => {
  const tablas = () => ({
    teams: [equipo({}), equipo({ id: 'tb', club_id: 'club-b' })],
    ffcv_groups: [G, G_OTRA_COMP],
    ffcv_group_standings: [fila({ position: 2 }), fila({ position: 1, team_code: '9100' })],
    ffcv_group_matches: [
      partido({}),
      partido({
        id: 'm2',
        acta_code: '7002',
        round: 2,
        home_team_code: '9300',
        away_team_code: '9400',
        status: 'pendiente',
        home_goals: null,
        away_goals: null,
      }),
      partido({ id: 'm9', group_id: 'g9', acta_code: '7999' }),
    ],
    ffcv_group_sanctions: [
      {
        id: 's1',
        group_id: 'g1',
        team_code: '9001',
        person_kind: 'entrenador',
        person_name: 'Uno',
        sanctioned_on: '2026-10-05',
        matches_banned: 2,
        reason: null,
        round: 4,
      },
      {
        id: 's2',
        group_id: 'g1',
        team_code: '9100',
        person_kind: 'jugador',
        person_name: 'De otro',
        sanctioned_on: null,
        matches_banned: 1,
        reason: null,
      },
      {
        id: 's3',
        group_id: 'g9',
        team_code: '9001',
        person_kind: 'jugador',
        person_name: 'Otro grupo',
        sanctioned_on: null,
        matches_banned: 1,
        reason: null,
      },
    ],
  });

  it('el grupo exacto del equipo: clasificación marcada, todos sus partidos y SUS sanciones', async () => {
    const { db, consultas } = dobleSupabase({ tablas: tablas() });
    const r = await leerVistaDeEquipoFromClient(db, { clubId: CLUB, teamId: 't1' });
    if (!r.ok) throw new Error('debía leer');
    expect(r.datos.estado).toBe('con_datos');
    expect(r.datos.clasificacion.map((f) => [f.position, f.esEste])).toEqual([
      [1, false],
      [2, true],
    ]);
    expect(r.datos.jornadas.map((j) => j.partidos.map((p) => p.acta_code))).toEqual([
      ['7001'],
      ['7002'],
    ]);
    expect(r.datos.sanciones.map((s) => [s.person_name, s.round])).toEqual([['Uno', 4]]);
    expect(consultas.find((c) => c.tabla === 'ffcv_group_sanctions')?.filtros).toEqual([
      'group_id=g1',
      'team_code=9001',
    ]);
  });

  it('un equipo de otro club es «no_encontrado»', async () => {
    const { db, consultas } = dobleSupabase({ tablas: tablas() });
    const r = await leerVistaDeEquipoFromClient(db, { clubId: CLUB, teamId: 'tb' });
    expect(r).toEqual({ ok: false, motivo: 'no_encontrado' });
    expect(consultas[0]?.filtros).toEqual(['id=tb', `club_id=${CLUB}`]);
  });

  it('vinculado sin grupo descargado: «sin_datos»; sin código: «sin_vincular»', async () => {
    const sinGrupo = dobleSupabase({ tablas: { ...tablas(), ffcv_groups: [] } });
    const a = await leerVistaDeEquipoFromClient(sinGrupo.db, { clubId: CLUB, teamId: 't1' });
    expect(a).toMatchObject({ ok: true, datos: { estado: 'sin_datos' } });

    const sinCodigo = dobleSupabase({
      tablas: { ...tablas(), teams: [equipo({ ffcv_team_code: null })] },
    });
    const b = await leerVistaDeEquipoFromClient(sinCodigo.db, { clubId: CLUB, teamId: 't1' });
    expect(b).toMatchObject({ ok: true, datos: { estado: 'sin_vincular' } });
    expect(sinCodigo.consultas.map((c) => c.tabla)).toEqual(['teams']);
  });

  it.each([
    'teams',
    'ffcv_groups',
    'ffcv_group_standings',
    'ffcv_group_matches',
    'ffcv_group_sanctions',
  ])('si falla la lectura de %s es un ERROR, no una pantalla vacía', async (tabla) => {
    const { db } = dobleSupabase({ tablas: tablas(), errores: { [tabla]: 'caída' } });
    const r = await leerVistaDeEquipoFromClient(db, { clubId: CLUB, teamId: 't1' });
    expect(r).toEqual({ ok: false, motivo: 'lectura', detalle: 'caída' });
  });
});
