import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayerStatsEvent } from '@misterfc/core';
import { buildPlayerStatsRows } from './player-stats';

/**
 * Punto 7 — los minutos y estadísticas de cada jugador en el directo de la app.
 * La cuenta es de core (la misma que la web); aquí se prueba quién sale, en qué
 * orden y con qué marca, y que la pantalla le pasa al cálculo lo que hay en la cola.
 */

const ROSTER = [
  { playerId: 'T1', label: 'Ana', dorsal: 1 },
  { playerId: 'T2', label: 'Bea', dorsal: 2 },
  { playerId: 'S1', label: 'Carla', dorsal: 12 },
  { playerId: 'A1', label: 'Dani', dorsal: 14 },
];

const ev = (over: Partial<PlayerStatsEvent> & { id: string; type: string }): PlayerStatsEvent => ({
  playerId: null,
  relatedPlayerId: null,
  clockSeconds: 0,
  outcome: null,
  ...over,
});

describe('buildPlayerStatsRows', () => {
  it('los del campo primero, luego el resto de la convocatoria, con sus minutos', () => {
    const rows = buildPlayerStatsRows({
      // Tras el cambio, en el campo están T2 y S1 (en ese orden del campo).
      onFieldIds: ['T2', 'S1'],
      roster: ROSTER,
      starterIds: ['T1', 'T2'],
      events: [
        ev({
          id: 'e1',
          type: 'substitution',
          playerId: 'T1',
          relatedPlayerId: 'S1',
          clockSeconds: 600,
        }),
        ev({ id: 'e2', type: 'goal', playerId: 'S1', clockSeconds: 900 }),
      ],
      matchClockSeconds: 1500,
      absentIds: ['A1'],
    });
    expect(rows.map((r) => [r.label, r.dorsal, r.playedMinutes, r.goals])).toEqual([
      ['Bea', 2, 25, 0],
      ['Carla', 12, 15, 1],
      ['Ana', 1, 10, 0],
      ['Dani', 14, 0, 0],
    ]);
    expect(rows.find((r) => r.playerId === 'A1')?.absent).toBe(true);
    expect(rows.find((r) => r.playerId === 'T1')?.absent).toBe(false);
  });

  it('un titular que no está en la convocatoria SIGUE saliendo, con sus minutos', () => {
    const rows = buildPlayerStatsRows({
      onFieldIds: ['T1'],
      roster: ROSTER.slice(0, 1),
      starterIds: ['T1', 'X9'],
      events: [],
      matchClockSeconds: 120,
      absentIds: [],
    });
    expect(rows.map((r) => [r.playerId, r.label, r.playedMinutes])).toEqual([
      ['T1', 'Ana', 2],
      ['X9', '—', 2],
    ]);
  });

  it('dos amarillas = expulsado, y la roja corta sus minutos', () => {
    const rows = buildPlayerStatsRows({
      onFieldIds: ['T2'],
      roster: ROSTER,
      starterIds: ['T1', 'T2'],
      events: [
        ev({ id: 'y1', type: 'yellow_card', playerId: 'T1', clockSeconds: 60 }),
        ev({ id: 'y2', type: 'yellow_card', playerId: 'T1', clockSeconds: 120 }),
        ev({ id: 'r1', type: 'red_card', playerId: 'T2', clockSeconds: 300 }),
      ],
      matchClockSeconds: 600,
      absentIds: [],
    });
    const t1 = rows.find((r) => r.playerId === 'T1');
    const t2 = rows.find((r) => r.playerId === 'T2');
    expect([t1?.expelled, t1?.yellowCards]).toEqual([true, 2]);
    expect([t2?.expelled, t2?.redCards, t2?.playedMinutes]).toEqual([true, 1, 5]);
    expect(rows.find((r) => r.playerId === 'S1')?.expelled).toBe(false);
  });
});

describe('la pantalla del directo alimenta la tabla con la cola', () => {
  const src = readFileSync(join(__dirname, '../screens/staff/directo.tsx'), 'utf8').replace(
    /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
    '',
  );

  it('lee las entradas en la misma lectura del directo, y les suma la cola', () => {
    expect(src).toMatch(/getPlayerStatsInputsFromClient\(sb, eventId\)/);
    expect(src).toMatch(/playerStatsEventsWithQueue\(data\.stats\.events, queue\.overlay\)/);
  });

  it('pinta la tarjeta con las filas (y con null cuando la lectura falló)', () => {
    expect(src).toMatch(/<PlayerStatsCard rows=\{statsRows\} \/>/);
    expect(src).toMatch(/const statsRows = data\.stats\s*\?\s*buildPlayerStatsRows\(/);
  });
});
