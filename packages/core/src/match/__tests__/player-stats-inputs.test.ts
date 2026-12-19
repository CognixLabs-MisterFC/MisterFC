import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../supabase/types';
import {
  getPlayerStatsInputsFromClient,
  playerStatsEventsWithQueue,
  PLAYER_STATS_EVENT_TYPES,
  type PlayerStatsEvent,
} from '../player-stats-inputs';
import { computePlayerMatchStats } from '../playing-time';
import type { QueuedMatchEventRow } from '../event-queue';

/**
 * Punto 7: los minutos y las estadísticas de cada jugador en el directo de la app.
 * La cuenta es la de core (`computePlayerMatchStats`, la misma que la web); lo que
 * se protege aquí es lo que la ALIMENTA: qué se lee, qué se cuenta de la cola sin
 * subir y qué NO se cuenta. Un minutaje mal alimentado no falla: sale un número
 * creíble y equivocado, y acaba en la conversación con una familia.
 */

type Res = { data: unknown; error?: { message: string } | null };
type Filtro = { tabla: string; eq: [string, unknown][]; inCol?: string; inVals?: unknown[] };

function makeClient(tablas: Record<string, Res>) {
  const pedido: Filtro[] = [];
  const sb = {
    from: (tabla: string) => {
      const f: Filtro = { tabla, eq: [] };
      pedido.push(f);
      const res = tablas[tabla] ?? { data: null, error: null };
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.eq = (col: string, v: unknown) => {
        f.eq.push([col, v]);
        return chain;
      };
      chain.in = (col: string, vals: unknown[]) => {
        f.inCol = col;
        f.inVals = vals;
        return chain;
      };
      chain.then = (resolve: (v: unknown) => unknown) =>
        resolve({ data: res.data ?? [], error: res.error ?? null });
      return chain;
    },
  } as unknown as SupabaseClient<Database>;
  return { sb, pedido };
}

const EVENTO = 'evt-1';

describe('getPlayerStatsInputsFromClient — lo que se lee', () => {
  it('lee el once CONGELADO del partido y sus eventos propios contables, mapeados', async () => {
    const { sb, pedido } = makeClient({
      match_starters: { data: [{ player_id: 'T1' }, { player_id: 'T2' }] },
      match_events: {
        data: [
          {
            id: 'e1',
            type: 'substitution',
            player_id: 'T1',
            related_player_id: 'S1',
            clock_seconds: 600,
            metadata: {},
          },
          {
            id: 'e2',
            type: 'penalty',
            player_id: 'T2',
            related_player_id: null,
            clock_seconds: 900,
            metadata: { outcome: 'scored' },
          },
        ],
      },
    });

    const r = await getPlayerStatsInputsFromClient(sb, EVENTO);

    // Premisa primero: si el mock no respondiera por estos nombres, lo de abajo
    // saldría vacío y «bien».
    expect(r.starterIds).toEqual(['T1', 'T2']);
    expect(r.events).toEqual([
      {
        id: 'e1',
        type: 'substitution',
        playerId: 'T1',
        relatedPlayerId: 'S1',
        clockSeconds: 600,
        outcome: null,
      },
      {
        id: 'e2',
        type: 'penalty',
        playerId: 'T2',
        relatedPlayerId: null,
        clockSeconds: 900,
        outcome: 'scored',
      },
    ]);

    const starters = pedido.find((p) => p.tabla === 'match_starters');
    expect(starters?.eq).toEqual([['event_id', EVENTO]]);
    const eventos = pedido.find((p) => p.tabla === 'match_events');
    // Solo los PROPIOS: el autogol de un niño nuestro es una fila del rival con
    // nuestro player_id, y leerla aquí le apuntaría un gol a favor.
    expect(eventos?.eq).toEqual([
      ['event_id', EVENTO],
      ['side', 'own'],
    ]);
    expect(eventos?.inCol).toBe('type');
    expect(eventos?.inVals).toEqual([...PLAYER_STATS_EVENT_TYPES]);
  });

  it('LANZA si falla el once: un once vacío se pintaría como «todos llevan 0 minutos»', async () => {
    const { sb } = makeClient({
      match_starters: { data: null, error: { message: 'boom' } },
      match_events: { data: [] },
    });
    await expect(getPlayerStatsInputsFromClient(sb, EVENTO)).rejects.toThrow('match_starters');
  });

  it('LANZA si fallan los eventos: sin cambios, los titulares sumarían el partido entero', async () => {
    const { sb } = makeClient({
      match_starters: { data: [{ player_id: 'T1' }] },
      match_events: { data: null, error: { message: 'boom' } },
    });
    await expect(getPlayerStatsInputsFromClient(sb, EVENTO)).rejects.toThrow('match_events');
  });
});

function fila(over: Partial<QueuedMatchEventRow>): QueuedMatchEventRow {
  return {
    id: 'q',
    event_id: EVENTO,
    club_id: 'club',
    created_by: 'u',
    side: 'own',
    type: 'goal',
    player_id: null,
    related_player_id: null,
    rival_dorsal: null,
    period: 'first_half',
    clock_seconds: 0,
    display_minute: 1,
    metadata: {},
    ...over,
  };
}

describe('playerStatsEventsWithQueue — lo que aún no ha subido también cuenta', () => {
  const persistido: PlayerStatsEvent[] = [
    { id: 'p1', type: 'goal', playerId: 'T2', relatedPlayerId: null, clockSeconds: 300 },
  ];

  it('un CAMBIO en la cola mueve los minutos ya, sin esperar a la subida', () => {
    const eventos = playerStatsEventsWithQueue(persistido, [
      fila({
        id: 'q1',
        type: 'substitution',
        player_id: 'T1',
        related_player_id: 'S1',
        clock_seconds: 600,
      }),
    ]);
    const stats = computePlayerMatchStats({
      starterIds: ['T1', 'T2'],
      events: eventos,
      matchClockSeconds: 1200,
      rosterIds: ['T1', 'T2', 'S1'],
    });
    expect(stats.map((s) => [s.playerId, s.playedMinutes, s.goals])).toEqual([
      ['T1', 10, 0],
      ['T2', 20, 1],
      ['S1', 10, 0],
    ]);
  });

  it('el resultado del PENALTI viaja con la fila: marcado suma gol, parado no', () => {
    const eventos = playerStatsEventsWithQueue(
      [],
      [
        fila({ id: 'q1', type: 'penalty', player_id: 'T1', metadata: { outcome: 'scored' } }),
        fila({ id: 'q2', type: 'penalty', player_id: 'T2', metadata: { outcome: 'saved' } }),
      ],
    );
    const stats = computePlayerMatchStats({
      starterIds: ['T1', 'T2'],
      events: eventos,
      matchClockSeconds: 60,
      rosterIds: ['T1', 'T2'],
    });
    expect(stats.map((s) => [s.playerId, s.goals])).toEqual([
      ['T1', 1],
      ['T2', 0],
    ]);
  });

  it('el AUTOGOL de un niño nuestro (fila del rival) no le cuenta como gol suyo', () => {
    const eventos = playerStatsEventsWithQueue(persistido, [
      fila({ id: 'q1', side: 'rival', type: 'goal', player_id: 'T1' }),
    ]);
    // Ancla positiva: la fila persistida sí está.
    expect(eventos.map((e) => e.id)).toEqual(['p1']);
  });

  it('lo que no es de la tabla (córner, falta) no entra; y lo ya subido no se duplica', () => {
    const eventos = playerStatsEventsWithQueue(persistido, [
      fila({ id: 'q1', type: 'corner' }),
      fila({ id: 'q2', type: 'foul', player_id: 'T1' }),
      fila({ id: 'p1', type: 'goal', player_id: 'T2', clock_seconds: 300 }),
      fila({ id: 'q3', type: 'yellow_card', player_id: 'T1' }),
    ]);
    expect(eventos.map((e) => e.id).sort()).toEqual(['p1', 'q3']);
  });
});
