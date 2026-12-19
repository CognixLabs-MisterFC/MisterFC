import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/types';
import { mergeLiveEvents } from './event';
import type { QueuedMatchEventRow } from './event-queue';
import type { MatchEventLite } from './playing-time';

/**
 * Punto 7 de la ronda de pruebas (18-12-2026): «En directo, ver los minutos y
 * estadísticas de cada jugador» — en la APP. La web ya los enseña (F7.8) con el
 * motor de core (`computePlayerMatchStats`); aquí está lo que ese motor necesita
 * leer, para que la app lo calcule igual y no con una cuenta propia.
 *
 * Dos lecturas, las mismas que hace la web:
 *  - el once CONGELADO al pitido (`match_starters`), no la alineación oficial: un
 *    cambio en la alineación después de empezar no puede regalar minutos;
 *  - los eventos PROPIOS que cuentan (cambios, goles, asistencias, tarjetas,
 *    penaltis), con su jugador. Solo `side='own'`: el autogol de un niño nuestro
 *    es un gol del RIVAL con nuestro `player_id`, y contarlo como suyo le apuntaría
 *    un gol a favor que metió en contra.
 */

/** Un evento del motor de minutos con su id, para fusionar servidor y cola. */
export type PlayerStatsEvent = MatchEventLite & { id: string };

export type PlayerStatsInputs = {
  /** Once inicial congelado al pitido. Vacío si el partido no ha empezado. */
  starterIds: string[];
  /** Eventos propios contables, con su id. */
  events: PlayerStatsEvent[];
};

/** Los tipos que mueven minutos (cambio, roja) o suman en la tabla. */
export const PLAYER_STATS_EVENT_TYPES = [
  'substitution',
  'goal',
  'assist',
  'yellow_card',
  'red_card',
  'penalty',
] as const;

const CONTABLE = new Set<string>(PLAYER_STATS_EVENT_TYPES);

/**
 * Lee lo que necesita la tabla. LANZA si falla cualquiera de las dos lecturas: un
 * once vacío por un error de red se pintaría como «todos llevan 0 minutos», que
 * es un dato falso con cara de dato bueno. Quien llama decide qué enseña.
 */
export async function getPlayerStatsInputsFromClient(
  supabase: SupabaseClient<Database>,
  eventId: string,
): Promise<PlayerStatsInputs> {
  const { data: starterRows, error: startersErr } = await supabase
    .from('match_starters')
    .select('player_id')
    .eq('event_id', eventId);
  if (startersErr) throw new Error(`match_starters: ${startersErr.message}`);

  const { data: eventRows, error: eventsErr } = await supabase
    .from('match_events')
    .select('id, type, player_id, related_player_id, clock_seconds, metadata')
    .eq('event_id', eventId)
    .eq('side', 'own')
    .in('type', [...PLAYER_STATS_EVENT_TYPES]);
  if (eventsErr) throw new Error(`match_events: ${eventsErr.message}`);

  return {
    starterIds: (starterRows ?? []).map((r) => r.player_id as string),
    events: (eventRows ?? []).map((r) => ({
      id: r.id as string,
      type: r.type as string,
      playerId: (r.player_id as string | null) ?? null,
      relatedPlayerId: (r.related_player_id as string | null) ?? null,
      clockSeconds: r.clock_seconds as number,
      outcome: (r.metadata as { outcome?: string } | null)?.outcome ?? null,
    })),
  };
}

/**
 * Los eventos del servidor MÁS los que siguen en la cola de la app (sin subir):
 * sin esto, un cambio tocado sin cobertura no movería los minutos hasta que la
 * fila subiera. Mismo filtro que la lectura (propios y contables), y sin duplicar
 * una fila que ya está en los dos sitios (`mergeLiveEvents`, por id).
 */
export function playerStatsEventsWithQueue(
  persisted: readonly PlayerStatsEvent[],
  queued: readonly QueuedMatchEventRow[],
): PlayerStatsEvent[] {
  const pendientes: PlayerStatsEvent[] = queued
    .filter((r) => r.side === 'own' && CONTABLE.has(r.type))
    .map((r) => ({
      id: r.id,
      type: r.type,
      playerId: r.player_id,
      relatedPlayerId: r.related_player_id,
      clockSeconds: r.clock_seconds,
      outcome: r.metadata.outcome ?? null,
    }));
  return mergeLiveEvents(persisted, pendientes);
}
