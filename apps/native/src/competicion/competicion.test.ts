import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilaDelIndice, VistaDelEquipo } from '@misterfc/core';
import type { NativeDbClient } from '@/data/client-data';
import { fechaDeGrupo, leerIndice, leerVista, lineaDelIndice, teamIdValido } from './competicion';

const core = vi.hoisted(() => ({
  getActiveSeasonLabelFromClient: vi.fn(),
  leerIndiceDeCompeticionFromClient: vi.fn(),
  leerVistaDeEquipoFromClient: vi.fn(),
}));
vi.mock('@misterfc/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@misterfc/core')>()),
  ...core,
}));

const sb = {} as NativeDbClient;
const CLUB = '11111111-1111-4111-8111-111111111111';
const TEAM = '22222222-2222-4222-8222-222222222222';

function fila(p: Partial<FilaDelIndice>): FilaDelIndice {
  return {
    teamId: TEAM,
    nombre: 'Infantil A',
    estado: 'con_datos',
    posicion: 3,
    puntos: 7,
    ultimo: null,
    ...p,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  core.getActiveSeasonLabelFromClient.mockResolvedValue('2026-27');
});

describe('leerIndice', () => {
  it('lee el índice del club en su temporada ACTIVA', async () => {
    core.leerIndiceDeCompeticionFromClient.mockResolvedValue({ ok: true, datos: [fila({})] });
    await expect(leerIndice(sb, CLUB)).resolves.toEqual([fila({})]);
    expect(core.getActiveSeasonLabelFromClient).toHaveBeenCalledWith(sb, CLUB);
    expect(core.leerIndiceDeCompeticionFromClient).toHaveBeenCalledWith(sb, {
      clubId: CLUB,
      season: '2026-27',
    });
  });

  it('un fallo de lectura LANZA (para que la caché sirva lo último bueno), no devuelve []', async () => {
    core.leerIndiceDeCompeticionFromClient.mockResolvedValue({
      ok: false,
      motivo: 'lectura',
      detalle: 'caída',
    });
    await expect(leerIndice(sb, CLUB)).rejects.toThrow('caída');
  });
});

describe('leerVista', () => {
  const vista = { estado: 'sin_datos' } as VistaDelEquipo;

  it('con datos, la vista', async () => {
    core.leerVistaDeEquipoFromClient.mockResolvedValue({ ok: true, datos: vista });
    await expect(leerVista(sb, CLUB, TEAM)).resolves.toEqual({ encontrado: true, vista });
    expect(core.leerVistaDeEquipoFromClient).toHaveBeenCalledWith(sb, {
      clubId: CLUB,
      teamId: TEAM,
    });
  });

  it('«no encontrado» es una respuesta, no un fallo', async () => {
    core.leerVistaDeEquipoFromClient.mockResolvedValue({ ok: false, motivo: 'no_encontrado' });
    await expect(leerVista(sb, CLUB, TEAM)).resolves.toEqual({ encontrado: false });
  });

  it('un fallo de lectura LANZA', async () => {
    core.leerVistaDeEquipoFromClient.mockResolvedValue({
      ok: false,
      motivo: 'lectura',
      detalle: 'caída',
    });
    await expect(leerVista(sb, CLUB, TEAM)).rejects.toThrow('caída');
  });
});

describe('lineaDelIndice', () => {
  it('una clave por estado', () => {
    expect(lineaDelIndice(fila({ estado: 'sin_vincular' }))).toEqual({
      clave: 'competicion.index.not_linked',
    });
    expect(lineaDelIndice(fila({ estado: 'sin_datos' }))).toEqual({
      clave: 'competicion.index.no_data',
    });
    expect(lineaDelIndice(fila({ posicion: null, puntos: null }))).toEqual({
      clave: 'competicion.index.not_in_standings',
    });
  });

  it('con posición, la posición y los puntos (también negativos)', () => {
    expect(lineaDelIndice(fila({ posicion: 12, puntos: -3 }))).toEqual({
      clave: 'competicion.index.position_points',
      valores: { posicion: 12, puntos: -3 },
    });
  });
});

describe('teamIdValido', () => {
  it('un uuid pasa', () => {
    expect(teamIdValido(TEAM)).toBe(TEAM);
  });

  it('lo que rompería la clave de caché (o no es un uuid) se trata como ausente', () => {
    expect(teamIdValido('abc:def')).toBeNull();
    // Un uuid bueno con algo pegado sigue rompiendo la clave: tiene que ser ENTERO.
    expect(teamIdValido(`${TEAM}:x`)).toBeNull();
    expect(teamIdValido('../x')).toBeNull();
    expect(teamIdValido('')).toBeNull();
    expect(teamIdValido(undefined)).toBeNull();
  });
});

describe('fechaDeGrupo', () => {
  const t = (k: string) => `<${k}>`;

  it('día sin cero y el mes del catálogo (octubre es el índice 9)', () => {
    expect(fechaDeGrupo(t, '2026-10-04')).toBe('4 <calendario.date.month.9>');
    expect(fechaDeGrupo(t, '2027-01-31')).toBe('31 <calendario.date.month.0>');
  });

  it('no pasa por Date: ningún huso la mueve de día', () => {
    const tz = process.env.TZ;
    process.env.TZ = 'America/New_York';
    try {
      expect(fechaDeGrupo(t, '2026-10-04')).toBe('4 <calendario.date.month.9>');
    } finally {
      process.env.TZ = tz;
    }
  });

  it('una fecha que no se entiende sale tal cual, no como «NaN»', () => {
    expect(fechaDeGrupo(t, 'mañana')).toBe('mañana');
    expect(fechaDeGrupo(t, '2026-13-01')).toBe('2026-13-01');
  });
});
