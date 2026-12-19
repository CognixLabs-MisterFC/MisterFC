import {
  computePlayerMatchStats,
  deriveExpelledPlayers,
  type PlayerMatchStats,
  type PlayerStatsEvent,
} from '@misterfc/core';

/**
 * Punto 7 — las filas de «minutos y estadísticas» del directo de la app.
 *
 * La CUENTA no es de aquí: es `computePlayerMatchStats` de core, la misma que usa
 * la web, para que el entrenador no vea un minutaje en el móvil y otro en el
 * ordenador. Aquí solo se decide QUIÉN sale y en qué ORDEN, y se marcan los
 * ausentes y los expulsados.
 */

export type StatsPlayerInfo = { playerId: string; label: string; dorsal: number | null };

export type PlayerStatsRow = PlayerMatchStats & {
  label: string;
  dorsal: number | null;
  /** «No viene» (match_absences): 0 minutos, y no es que haya jugado poco. */
  absent: boolean;
  /** 1 roja o 2 amarillas, contando también las tarjetas que siguen en la cola. */
  expelled: boolean;
};

export function buildPlayerStatsRows(input: {
  /** Los que están en el campo AHORA, en el orden del campo: van primero. */
  onFieldIds: readonly string[];
  /** La convocatoria, en su orden: el resto va detrás. */
  roster: readonly StatsPlayerInfo[];
  /** Once congelado al pitido (match_starters). */
  starterIds: readonly string[];
  /** Eventos propios contables, servidor + cola (`playerStatsEventsWithQueue`). */
  events: readonly PlayerStatsEvent[];
  matchClockSeconds: number;
  absentIds: readonly string[];
}): PlayerStatsRow[] {
  const info = new Map(input.roster.map((p) => [p.playerId, p] as const));
  // Sin duplicados, y con los titulares que no estén en la convocatoria (defensivo,
  // como la web): un titular que desaparece de la tabla se lleva sus minutos.
  const ids: string[] = [];
  const visto = new Set<string>();
  for (const id of [
    ...input.onFieldIds,
    ...input.roster.map((p) => p.playerId),
    ...input.starterIds,
  ]) {
    if (visto.has(id)) continue;
    visto.add(id);
    ids.push(id);
  }

  const ausentes = new Set(input.absentIds);
  const expulsados = deriveExpelledPlayers(input.events);
  return computePlayerMatchStats({
    starterIds: input.starterIds,
    events: input.events,
    matchClockSeconds: input.matchClockSeconds,
    absentIds: input.absentIds,
    rosterIds: ids,
  }).map((s) => ({
    ...s,
    label: info.get(s.playerId)?.label ?? '—',
    dorsal: info.get(s.playerId)?.dorsal ?? null,
    absent: ausentes.has(s.playerId),
    expelled: expulsados.has(s.playerId),
  }));
}
