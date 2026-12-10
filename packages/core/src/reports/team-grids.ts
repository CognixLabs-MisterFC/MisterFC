/**
 * Informes por equipo en cuadrícula: jugadores en filas, fechas en columnas (PURO).
 *
 * Dos cuadrículas, decididas por Jose el 10-12-2026:
 *
 *  - ASISTENCIA a entrenos. Celda: fue / no fue. «Fue» = `isAttendedCode` (presente
 *    o entreno diferenciado). NUNCA el código: «Si un crío faltó por lesión, eso no
 *    va en una cuadrícula que ve el equipo entero». Por eso la celda es un literal
 *    cerrado y el código no sale de esta función. Celda vacía si al jugador no se le
 *    pasó lista ese día o si no estaba en el equipo. Total «fue / con lista» de cada
 *    jugador: el denominador son los entrenos en los que a ÉL se le pasó lista, no
 *    los del equipo. Así una familia, que solo lee las marcas de su hijo, ve el mismo
 *    total que el entrenador ve en esa fila.
 *
 *  - MINUTOS de partidos cerrados. Celda: los minutos jugados; «0» si estuvo
 *    convocado y no jugó; «—» si no estuvo convocado. «La diferencia entre «0» y «—»
 *    es lo que da valor al informe.» Convocado = la definición canónica de
 *    `callupRatioForPlayer`: en el equipo a la fecha y sin `discarded` en
 *    `callup_decisions` (en un partido de torneo, en la cabecera). Total: la suma de
 *    minutos.
 *
 * La pertenencia al equipo se mira con la fecha CIVIL de Madrid del evento.
 */

import { isAttendedCode } from '../attendance/weekly-training';
import type { AttendanceCode } from '../schemas/attendance';
import { callupEventIdFor } from '../events/aggregation';
import { dayBucketMadrid } from '../notifications/dedupe';

/** Rango de fechas civiles (Madrid), las dos inclusive, 'YYYY-MM-DD'. */
export type ReportRange = { from: string; to: string };

export type GridPlayer = {
  playerId: string;
  firstName: string;
  lastName: string | null;
  dorsal: number | null;
};

export type GridMembership = {
  player_id: string;
  /** Fecha civil de alta (YYYY-MM-DD). */
  joined_at: string;
  /** Fecha civil de baja (YYYY-MM-DD) o null si sigue. */
  left_at: string | null;
};

export type GridColumn = {
  eventId: string;
  startsAt: string;
  /** Fecha civil de Madrid del evento (YYYY-MM-DD). */
  date: string;
  title: string;
  opponentName: string | null;
};

/** Sin el código de asistencia, a propósito (ver cabecera). */
export type AttendanceCell = 'attended' | 'missed' | 'no_mark' | 'not_in_team';

export type AttendanceGridRow = {
  player: GridPlayer;
  /** Entrenos a los que fue. */
  attended: number;
  /** Entrenos en los que a este jugador se le pasó lista. */
  marked: number;
  cells: AttendanceCell[];
};

export type AttendanceGrid = { columns: GridColumn[]; rows: AttendanceGridRow[] };

/**
 * `played` = tiene minutos registrados (puede ser 0 si entró en el descuento);
 * `unused` = convocado y no jugó → «0»; `not_called` = no convocado → «—»;
 * `not_in_team` = aún no estaba o ya no estaba en el equipo.
 */
export type MinutesCell =
  | { kind: 'played'; minutes: number }
  | { kind: 'unused' }
  | { kind: 'not_called' }
  | { kind: 'not_in_team' };

export type MinutesGridRow = {
  player: GridPlayer;
  totalMinutes: number;
  cells: MinutesCell[];
};

export type MinutesGrid = { columns: GridColumn[]; rows: MinutesGridRow[] };

const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** ¿Es un rango válido? Dos fechas civiles reales y `from <= to`. */
export function isValidReportRange(range: ReportRange): boolean {
  const real = (d: string) =>
    CIVIL_DATE.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
  return real(range.from) && real(range.to) && range.from <= range.to;
}

/** Fecha civil de Madrid de un instante ISO. */
export function madridDateOf(iso: string): string {
  return dayBucketMadrid(new Date(iso));
}

function inTeamOn(memberships: readonly GridMembership[], date: string): boolean {
  return memberships.some((m) => m.joined_at <= date && (m.left_at == null || m.left_at >= date));
}

function membershipsByPlayer(
  memberships: readonly GridMembership[],
): Map<string, GridMembership[]> {
  const out = new Map<string, GridMembership[]>();
  for (const m of memberships) {
    const list = out.get(m.player_id) ?? [];
    list.push(m);
    out.set(m.player_id, list);
  }
  return out;
}

function toColumns(
  events: readonly {
    id: string;
    starts_at: string;
    title: string;
    opponent_name?: string | null;
  }[],
): GridColumn[] {
  return [...events]
    .sort((a, b) => (a.starts_at < b.starts_at ? -1 : a.starts_at > b.starts_at ? 1 : 0))
    .map((e) => ({
      eventId: e.id,
      startsAt: e.starts_at,
      date: madridDateOf(e.starts_at),
      title: e.title,
      opponentName: e.opponent_name ?? null,
    }));
}

/** Dorsal ascendente (sin dorsal al final), luego nombre. */
export function sortGridPlayers(players: readonly GridPlayer[]): GridPlayer[] {
  const name = (p: GridPlayer) => `${p.firstName} ${p.lastName ?? ''}`.trim();
  return [...players].sort((a, b) => {
    if (a.dorsal !== b.dorsal) {
      if (a.dorsal == null) return 1;
      if (b.dorsal == null) return -1;
      return a.dorsal - b.dorsal;
    }
    return name(a).localeCompare(name(b), 'es', { sensitivity: 'base' });
  });
}

export function buildAttendanceGrid(input: {
  trainings: readonly { id: string; starts_at: string; title: string }[];
  players: readonly GridPlayer[];
  memberships: readonly GridMembership[];
  marks: readonly { event_id: string; player_id: string; code: AttendanceCode }[];
}): AttendanceGrid {
  const columns = toColumns(input.trainings);
  const byPlayer = membershipsByPlayer(input.memberships);
  const attendedByKey = new Map<string, boolean>();
  for (const m of input.marks) {
    attendedByKey.set(`${m.player_id}:${m.event_id}`, isAttendedCode(m.code));
  }

  const rows = sortGridPlayers(input.players).map((player) => {
    const memberships = byPlayer.get(player.playerId) ?? [];
    let attended = 0;
    let marked = 0;
    const cells = columns.map((col): AttendanceCell => {
      if (!inTeamOn(memberships, col.date)) return 'not_in_team';
      const went = attendedByKey.get(`${player.playerId}:${col.eventId}`);
      if (went === undefined) return 'no_mark';
      marked += 1;
      if (went) {
        attended += 1;
        return 'attended';
      }
      return 'missed';
    });
    return { player, attended, marked, cells };
  });

  return { columns, rows };
}

export function buildMinutesGrid(input: {
  /** Partidos CERRADOS del equipo en el rango, sin cabeceras de torneo con partidos. */
  matches: readonly {
    id: string;
    starts_at: string;
    title: string;
    opponent_name: string | null;
    tournament_id: string | null;
  }[];
  players: readonly GridPlayer[];
  memberships: readonly GridMembership[];
  stats: readonly { event_id: string; player_id: string; minutes_played: number }[];
  /** Filas `discarded` de `callup_decisions`; `event_id` es el ANCLA (la cabecera en un torneo). */
  discarded: readonly { event_id: string; player_id: string }[];
}): MinutesGrid {
  const columns = toColumns(input.matches);
  const anchorOf = new Map(input.matches.map((m) => [m.id, callupEventIdFor(m)]));
  const byPlayer = membershipsByPlayer(input.memberships);
  const minutesByKey = new Map<string, number>();
  for (const s of input.stats) {
    minutesByKey.set(`${s.player_id}:${s.event_id}`, s.minutes_played);
  }
  const discardedKeys = new Set(input.discarded.map((d) => `${d.player_id}:${d.event_id}`));

  const rows = sortGridPlayers(input.players).map((player) => {
    const memberships = byPlayer.get(player.playerId) ?? [];
    let totalMinutes = 0;
    const cells = columns.map((col): MinutesCell => {
      const minutes = minutesByKey.get(`${player.playerId}:${col.eventId}`);
      if (minutes !== undefined) {
        totalMinutes += minutes;
        return { kind: 'played', minutes };
      }
      if (!inTeamOn(memberships, col.date)) return { kind: 'not_in_team' };
      const anchor = anchorOf.get(col.eventId) ?? col.eventId;
      if (discardedKeys.has(`${player.playerId}:${anchor}`)) return { kind: 'not_called' };
      return { kind: 'unused' };
    });
    return { player, totalMinutes, cells };
  });

  return { columns, rows };
}
