import { describe, expect, it } from 'vitest';
import {
  calendarioDelEquipo,
  filtrarSanciones,
  jornadaInicial,
  opcionesDeSanciones,
  pestanaDeCompeticion,
} from '../pestanas';
import type { JornadaVista, PartidoDeGrupo, SancionDeGrupo } from '../vista';

const NUESTRO = '9001';

let n = 0;
function partido(p: Partial<PartidoDeGrupo>): PartidoDeGrupo {
  n += 1;
  return {
    id: `p${n}`,
    acta_code: `${7000 + n}`,
    round: 1,
    match_date: '2026-10-04',
    kickoff_time: '10:00:00',
    home_team_code: NUESTRO,
    home_team_name: 'Club Uno A',
    away_team_code: '9100',
    away_team_name: 'Rival Uno',
    home_goals: null,
    away_goals: null,
    status: 'pendiente',
    ...p,
  };
}

function sancion(p: Partial<SancionDeGrupo>): SancionDeGrupo {
  n += 1;
  return {
    id: `s${n}`,
    team_code: NUESTRO,
    person_kind: 'jugador',
    person_name: 'Persona',
    sanctioned_on: '2026-10-05',
    matches_banned: 1,
    reason: null,
    round: null,
    ...p,
  };
}

function jornada(numero: number, estados: PartidoDeGrupo['status'][]): JornadaVista {
  return {
    jornada: numero,
    partidos: estados.map((status) => ({
      ...partido({ round: numero, status }),
      esDelEquipo: false,
    })),
  };
}

describe('pestanaDeCompeticion · la que pide la URL', () => {
  it('sin pestaña, o una que no existe, abre Clasificación', () => {
    expect(pestanaDeCompeticion(null)).toBe('clasificacion');
    expect(pestanaDeCompeticion(undefined)).toBe('clasificacion');
    expect(pestanaDeCompeticion('goleadores')).toBe('clasificacion');
    expect(pestanaDeCompeticion('Sanciones')).toBe('clasificacion');
  });

  it('cada pestaña válida se respeta', () => {
    expect(
      ['clasificacion', 'calendario', 'resultados', 'sanciones'].map(pestanaDeCompeticion),
    ).toEqual(['clasificacion', 'calendario', 'resultados', 'sanciones']);
  });
});

describe('calendarioDelEquipo · los partidos de TU equipo', () => {
  it('solo los suyos, por CÓDIGO: el nombre no cuenta', () => {
    const c = calendarioDelEquipo(
      [
        partido({ acta_code: 'nuestro-casa' }),
        partido({
          acta_code: 'nuestro-fuera',
          home_team_code: '9200',
          home_team_name: 'Rival Dos',
          away_team_code: NUESTRO,
          away_team_name: 'Otro nombre del nuestro',
        }),
        partido({ acta_code: 'mismo-nombre-otro-codigo', home_team_code: '9300' }),
        partido({ acta_code: 'ajeno', home_team_code: '9300', away_team_code: '9400' }),
      ],
      NUESTRO,
    );
    expect(c.map((p) => p.acta)).toEqual(['nuestro-casa', 'nuestro-fuera']);
  });

  it('local o visitante, y el rival es el otro equipo', () => {
    const c = calendarioDelEquipo(
      [
        partido({ round: 1, away_team_name: 'Rival Uno' }),
        partido({
          round: 2,
          home_team_code: '9200',
          home_team_name: 'Rival Dos',
          away_team_code: NUESTRO,
          away_team_name: 'Club Uno A',
        }),
      ],
      NUESTRO,
    );
    expect(c.map((p) => [p.jornada, p.enCasa, p.rival])).toEqual([
      [1, true, 'Rival Uno'],
      [2, false, 'Rival Dos'],
    ]);
  });

  it('en orden de jornada y, dentro de ella, por fecha y hora (sin fecha, al final)', () => {
    const c = calendarioDelEquipo(
      [
        partido({ acta_code: 'j3', round: 3, match_date: '2026-10-18' }),
        partido({ acta_code: 'j1-aplazado', round: 1, match_date: '2026-11-11' }),
        partido({ acta_code: 'j2-sin-fecha', round: 2, match_date: null, kickoff_time: null }),
        partido({
          acta_code: 'j2-tarde',
          round: 2,
          match_date: '2026-10-11',
          kickoff_time: '18:00:00',
        }),
        partido({
          acta_code: 'j2-pronto',
          round: 2,
          match_date: '2026-10-11',
          kickoff_time: '09:30:00',
        }),
      ],
      NUESTRO,
    );
    expect(c.map((p) => p.acta)).toEqual([
      'j1-aplazado',
      'j2-pronto',
      'j2-tarde',
      'j2-sin-fecha',
      'j3',
    ]);
  });

  it('el resultado, contado desde el equipo, solo si está jugado; si no, su estado', () => {
    const c = calendarioDelEquipo(
      [
        partido({ round: 1, status: 'jugado', home_goals: 3, away_goals: 1 }),
        partido({
          round: 2,
          status: 'jugado',
          home_team_code: '9200',
          away_team_code: NUESTRO,
          home_goals: 2,
          away_goals: 0,
        }),
        partido({ round: 3, status: 'jugado', home_goals: 1, away_goals: 1 }),
        partido({ round: 4, status: 'aplazado' }),
        partido({ round: 5 }),
      ],
      NUESTRO,
    );
    expect(c.map((p) => [p.jornada, p.estado, p.resultado])).toEqual([
      [1, 'jugado', { golesAFavor: 3, golesEnContra: 1, signo: 'G' }],
      [2, 'jugado', { golesAFavor: 0, golesEnContra: 2, signo: 'P' }],
      [3, 'jugado', { golesAFavor: 1, golesEnContra: 1, signo: 'E' }],
      [4, 'aplazado', null],
      [5, 'pendiente', null],
    ]);
  });

  it('lleva fecha y hora tal cual (null si no las hay)', () => {
    const [p] = calendarioDelEquipo([partido({ match_date: null, kickoff_time: null })], NUESTRO);
    expect([p?.fecha, p?.hora]).toEqual([null, null]);
  });
});

describe('jornadaInicial · con la que abre Resultados', () => {
  it('sin jornadas: null', () => {
    expect(jornadaInicial([])).toBeNull();
  });

  it('la jornada MÁS ALTA con algún partido jugado, venga en el orden que venga', () => {
    expect(
      jornadaInicial([
        jornada(5, ['pendiente', 'pendiente']),
        jornada(2, ['jugado']),
        jornada(4, ['pendiente', 'jugado', 'aplazado']),
        jornada(1, ['jugado', 'aplazado']),
        jornada(3, ['jugado']),
      ]),
    ).toBe(4);
  });

  it('si no se ha jugado ninguna, la primera, venga en el orden que venga', () => {
    expect(
      jornadaInicial([
        jornada(3, ['pendiente']),
        jornada(1, ['aplazado']),
        jornada(2, ['suspendido']),
      ]),
    ).toBe(1);
  });
});

describe('opcionesDeSanciones · lo que ofrecen los filtros', () => {
  it('si ninguna sanción trae jornada, no hay jornadas (el filtro no se enseña)', () => {
    expect(opcionesDeSanciones([sancion({}), sancion({ person_name: 'Otra' })]).jornadas).toEqual(
      [],
    );
  });

  it('las jornadas que traen, sin repetir y de menor a mayor; las vacías no cuentan', () => {
    expect(
      opcionesDeSanciones([
        sancion({ round: 5 }),
        sancion({ round: null }),
        sancion({ round: 2 }),
        sancion({ round: 5 }),
      ]).jornadas,
    ).toEqual([2, 5]);
  });

  it('jugadores, entrenadores y delegados, cada uno con su tipo, sin repetir y por nombre', () => {
    const { personas } = opcionesDeSanciones([
      sancion({ person_name: 'Bueno, Ana', person_kind: 'jugador' }),
      sancion({ person_name: 'Ruiz, Pepe', person_kind: 'delegado' }),
      sancion({ person_name: 'Álvarez, Luis', person_kind: 'entrenador' }),
      sancion({ person_name: 'Bueno, Ana', person_kind: 'jugador' }),
      sancion({ person_name: 'Bueno, Ana', person_kind: 'delegado' }),
    ]);
    expect(personas.map((p) => [p.nombre, p.tipo])).toEqual([
      ['Álvarez, Luis', 'entrenador'],
      ['Bueno, Ana', 'delegado'],
      ['Bueno, Ana', 'jugador'],
      ['Ruiz, Pepe', 'delegado'],
    ]);
    expect(new Set(personas.map((p) => p.clave)).size).toBe(4);
  });
});

describe('filtrarSanciones', () => {
  const todas = [
    sancion({ id: 'a', person_name: 'Ana', round: 2 }),
    sancion({ id: 'b', person_name: 'Ana', round: 5 }),
    sancion({ id: 'c', person_name: 'Ana', person_kind: 'delegado', round: 2 }),
    sancion({ id: 'd', person_name: 'Luis', round: null }),
  ];
  const clave = (nombre: string, tipo: SancionDeGrupo['person_kind']) =>
    opcionesDeSanciones(todas).personas.find((p) => p.nombre === nombre && p.tipo === tipo)
      ?.clave ?? 'falta';

  it('sin filtros, todas', () => {
    expect(filtrarSanciones(todas, { jornada: null, persona: null }).map((s) => s.id)).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });

  it('por jornada: las de esa jornada; una sin jornada no entra', () => {
    expect(filtrarSanciones(todas, { jornada: 2, persona: null }).map((s) => s.id)).toEqual([
      'a',
      'c',
    ]);
  });

  it('por persona: la jugadora Ana no es la delegada Ana', () => {
    expect(
      filtrarSanciones(todas, { jornada: null, persona: clave('Ana', 'jugador') }).map((s) => s.id),
    ).toEqual(['a', 'b']);
  });

  it('los dos filtros a la vez', () => {
    expect(
      filtrarSanciones(todas, { jornada: 5, persona: clave('Ana', 'jugador') }).map((s) => s.id),
    ).toEqual(['b']);
  });
});
