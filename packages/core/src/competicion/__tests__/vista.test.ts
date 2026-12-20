import { describe, expect, it } from 'vitest';
import {
  filaDelIndice,
  resultadoDelEquipo,
  ultimoResultado,
  vistaDelEquipo,
  type EquipoDeCompeticion,
  type FilaDeClasificacion,
  type PartidoDeGrupo,
  type SancionDeGrupo,
} from '../vista';

const NUESTRO = '9001';
const EQUIPO: EquipoDeCompeticion = {
  teamId: 't1',
  nombre: 'Infantil A',
  codigo: NUESTRO,
  ubicacion: { seasonCode: '22', competitionCode: '100', groupCode: '200' },
};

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

function fila(p: Partial<FilaDeClasificacion>): FilaDeClasificacion {
  return {
    position: 1,
    team_code: '9100',
    team_name: 'Rival Uno',
    played: 3,
    won: 1,
    drawn: 1,
    lost: 1,
    goals_for: 4,
    goals_against: 4,
    points: 4,
    ...p,
  };
}

function sancion(p: Partial<SancionDeGrupo>): SancionDeGrupo {
  return {
    id: `s${(n += 1)}`,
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

describe('resultadoDelEquipo · el partido contado desde el equipo', () => {
  it('de local, gana', () => {
    const r = resultadoDelEquipo(
      partido({ status: 'jugado', home_goals: 2, away_goals: 1 }),
      NUESTRO,
    );
    expect(r).toMatchObject({
      enCasa: true,
      rival: 'Rival Uno',
      golesAFavor: 2,
      golesEnContra: 1,
      signo: 'G',
    });
  });

  it('de visitante, los goles se dan la vuelta', () => {
    const r = resultadoDelEquipo(
      partido({
        status: 'jugado',
        home_team_code: '9100',
        home_team_name: 'Rival Uno',
        away_team_code: NUESTRO,
        away_team_name: 'Club Uno A',
        home_goals: 3,
        away_goals: 1,
      }),
      NUESTRO,
    );
    expect(r).toMatchObject({
      enCasa: false,
      rival: 'Rival Uno',
      golesAFavor: 1,
      golesEnContra: 3,
      signo: 'P',
    });
  });

  it('empate', () => {
    expect(
      resultadoDelEquipo(partido({ status: 'jugado', home_goals: 0, away_goals: 0 }), NUESTRO)
        ?.signo,
    ).toBe('E');
  });

  it('un partido no jugado, o que no es del equipo, no da resultado', () => {
    expect(resultadoDelEquipo(partido({ status: 'aplazado' }), NUESTRO)).toBeNull();
    expect(
      resultadoDelEquipo(partido({ status: 'jugado', home_goals: 1, away_goals: 0 }), '9999'),
    ).toBeNull();
  });

  it('el equipo se reconoce por CÓDIGO: un rival con el mismo nombre no cuenta', () => {
    const p = partido({
      status: 'jugado',
      home_goals: 1,
      away_goals: 0,
      home_team_code: '9555',
      home_team_name: 'Club Uno A',
    });
    expect(resultadoDelEquipo(p, NUESTRO)).toBeNull();
  });
});

describe('ultimoResultado · el último jugado', () => {
  it('manda la fecha: un aplazado de la J5 jugado después de la J12 es el último', () => {
    const r = ultimoResultado(
      [
        partido({
          round: 12,
          match_date: '2026-12-06',
          status: 'jugado',
          home_goals: 1,
          away_goals: 0,
        }),
        partido({
          round: 5,
          match_date: '2026-12-10',
          status: 'jugado',
          home_goals: 0,
          away_goals: 2,
        }),
        partido({ round: 13, match_date: '2026-12-13', status: 'pendiente' }),
      ],
      NUESTRO,
    );
    expect(r).toMatchObject({ jornada: 5, signo: 'P' });
  });

  it('a igualdad de fecha, la jornada más alta; sin fecha va detrás de con fecha', () => {
    const r = ultimoResultado(
      [
        partido({ round: 20, match_date: null, status: 'jugado', home_goals: 5, away_goals: 0 }),
        partido({
          round: 3,
          match_date: '2026-10-18',
          status: 'jugado',
          home_goals: 1,
          away_goals: 1,
        }),
        partido({
          round: 4,
          match_date: '2026-10-18',
          status: 'jugado',
          home_goals: 2,
          away_goals: 0,
        }),
      ],
      NUESTRO,
    );
    expect(r).toMatchObject({ jornada: 4 });
  });

  it('sin jugados, null', () => {
    expect(ultimoResultado([partido({})], NUESTRO)).toBeNull();
  });
});

describe('filaDelIndice', () => {
  it('sin código FFCV, o sin grupo, es «sin_vincular» (aunque haya datos)', () => {
    const grupo = { clasificacion: [fila({ team_code: NUESTRO })], partidos: [] };
    expect(filaDelIndice({ ...EQUIPO, codigo: null }, grupo).estado).toBe('sin_vincular');
    expect(filaDelIndice({ ...EQUIPO, ubicacion: null }, grupo).estado).toBe('sin_vincular');
  });

  it('vinculado pero sin grupo descargado es «sin_datos»', () => {
    expect(filaDelIndice(EQUIPO, null)).toEqual({
      teamId: 't1',
      nombre: 'Infantil A',
      estado: 'sin_datos',
      posicion: null,
      puntos: null,
      ultimo: null,
    });
  });

  it('con datos: posición y puntos de SU fila por código, y su último resultado', () => {
    const r = filaDelIndice(EQUIPO, {
      clasificacion: [
        fila({ position: 1, team_code: '9100', team_name: 'Infantil A', points: 30 }),
        fila({ position: 4, team_code: NUESTRO, team_name: 'Otro nombre', points: -2 }),
      ],
      partidos: [partido({ status: 'jugado', home_goals: 2, away_goals: 2 })],
    });
    expect(r).toMatchObject({
      estado: 'con_datos',
      posicion: 4,
      puntos: -2,
      ultimo: { signo: 'E' },
    });
  });

  it('si su fila no está en la clasificación, posición y puntos quedan a null, no a 0', () => {
    const r = filaDelIndice(EQUIPO, { clasificacion: [fila({})], partidos: [] });
    expect(r).toMatchObject({ estado: 'con_datos', posicion: null, puntos: null, ultimo: null });
  });
});

describe('vistaDelEquipo', () => {
  it('marca SOLO la fila con su código: ni la del mismo nombre ni las de código nulo', () => {
    const v = vistaDelEquipo(EQUIPO, {
      clasificacion: [
        fila({ position: 3, team_code: NUESTRO, team_name: 'Club Uno A' }),
        fila({ position: 1, team_code: '9555', team_name: 'Club Uno A' }),
        fila({ position: 2, team_code: null, team_name: 'Sin código' }),
      ],
      partidos: [],
      sanciones: [],
    });
    expect(v.clasificacion.map((f) => [f.position, f.esEste])).toEqual([
      [1, false],
      [2, false],
      [3, true],
    ]);
  });

  it('los partidos, jornada a jornada en orden, y dentro por fecha y hora (sin fecha al final)', () => {
    const v = vistaDelEquipo(EQUIPO, {
      clasificacion: [],
      partidos: [
        partido({
          round: 2,
          acta_code: 'b',
          match_date: null,
          home_team_code: '9300',
          away_team_code: '9400',
        }),
        partido({ round: 2, acta_code: 'c', match_date: '2026-10-11', kickoff_time: '12:00:00' }),
        partido({ round: 1, acta_code: 'a' }),
        partido({ round: 2, acta_code: 'd', match_date: '2026-10-11', kickoff_time: '09:30:00' }),
      ],
      sanciones: [],
    });
    expect(v.jornadas.map((j) => [j.jornada, j.partidos.map((p) => p.acta_code)])).toEqual([
      [1, ['a']],
      [2, ['d', 'c', 'b']],
    ]);
    expect(v.jornadas[1]?.partidos.map((p) => p.esDelEquipo)).toEqual([true, true, false]);
  });

  it('solo SUS sanciones, la más reciente primero y sin fecha al final', () => {
    const v = vistaDelEquipo(EQUIPO, {
      clasificacion: [],
      partidos: [],
      sanciones: [
        sancion({ person_name: 'Vieja', sanctioned_on: '2026-09-01' }),
        sancion({ person_name: 'Otro equipo', team_code: '9100', sanctioned_on: '2026-12-01' }),
        sancion({ person_name: 'Sin fecha', sanctioned_on: null, person_kind: 'delegado' }),
        sancion({ person_name: 'Nueva', sanctioned_on: '2026-11-01', person_kind: 'entrenador' }),
      ],
    });
    expect(v.sanciones.map((s) => s.person_name)).toEqual(['Nueva', 'Vieja', 'Sin fecha']);
  });

  it('sin grupo descargado: «sin_datos» y todo vacío; sin vincular: «sin_vincular»', () => {
    expect(vistaDelEquipo(EQUIPO, null)).toMatchObject({
      estado: 'sin_datos',
      clasificacion: [],
      jornadas: [],
    });
    expect(vistaDelEquipo({ ...EQUIPO, codigo: null }, null).estado).toBe('sin_vincular');
  });
});
