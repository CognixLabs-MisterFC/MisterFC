import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  applyDrainResult,
  buildMatchEventRow,
  countFailed,
  countPending,
  enqueueEvent,
  failedEntries,
  hasUnconfirmed,
  overlayRows,
  pendingForDrain,
  pruneConfirmed,
  dropFailedEntry,
  resetFailedToPending,
  upsertMatchEventFromClient,
  EMPTY_QUEUE,
  MAX_DRAIN_ATTEMPTS,
  type EventQueue,
  type QueuedMatchEventRow,
  type QuickEntryInput,
} from '../event-queue';
import { computeScore } from '../score';
import type { ClockPeriod } from '../clock';
import type { Database } from '../../supabase/types';

const EVENT = 'aaaaaaaa-0000-4000-8000-000000000001';
const CLUB = 'cccccccc-0000-4000-8000-000000000001';
const USER = 'uuuuuuuu-0000-4000-8000-000000000001';
const P1 = 'pppppppp-0000-4000-8000-000000000001';
const P2 = 'pppppppp-0000-4000-8000-000000000002';

// Reloj: 1ª parte corriendo desde un instante fijo; el evento cae a los 65s.
const STARTED = '2020-01-01T00:00:00.000Z';
const NOW = Date.parse(STARTED) + 65_000;
const PERIODS: ClockPeriod[] = [
  {
    period: 'first_half',
    ordinal: 1,
    baseOffsetSeconds: 0,
    accumulatedSeconds: 0,
    running: true,
    lastStartedAt: STARTED,
    ended: false,
  },
];

function ctx(id: string) {
  return { id, eventId: EVENT, clubId: CLUB, createdBy: USER, periods: PERIODS, nowMs: NOW };
}

const uid = (n: number) => `eeeeeeee-0000-4000-8000-00000000000${n}`;

// ─────────────────────────────────────────────────────────────────────────────
// Mock del cliente: registra los upserts por id respetando ignoreDuplicates, e
// inyecta fallo (error DEVUELTO = permanente) o excepción (LANZADA = transitorio).
// ─────────────────────────────────────────────────────────────────────────────
type UpsertMock = {
  client: SupabaseClient<Database>;
  rows: Map<string, QueuedMatchEventRow>;
  calls: number;
};

function makeClient(inject?: { returnCode?: string; returnMessage?: string; throwErr?: boolean }): UpsertMock {
  const rows = new Map<string, QueuedMatchEventRow>();
  let calls = 0;
  const client = {
    from(table: string) {
      expect(table).toBe('match_events');
      return {
        upsert(row: QueuedMatchEventRow, opts: { onConflict: string; ignoreDuplicates: boolean }) {
          calls += 1;
          // Contrato que la idempotencia EXIGE.
          expect(opts.onConflict).toBe('id');
          expect(opts.ignoreDuplicates).toBe(true);
          if (inject?.throwErr) {
            return Promise.reject(new Error('network down'));
          }
          if (inject?.returnCode || inject?.returnMessage) {
            return Promise.resolve({
              error: { code: inject.returnCode, message: inject.returnMessage ?? 'err' },
            });
          }
          // ignoreDuplicates: el primer id gana; repetir el mismo id es no-op.
          if (!rows.has(row.id)) rows.set(row.id, row);
          return Promise.resolve({ error: null });
        },
      };
    },
  } as unknown as SupabaseClient<Database>;
  return { client, get rows() { return rows; }, get calls() { return calls; } };
}

// ─────────────────────────────────────────────────────────────────────────────
describe('buildMatchEventRow (fila completa en el instante del toque)', () => {
  it('gol propio: side own, type goal, player_id, reloj derivado (65s)', () => {
    const row = buildMatchEventRow({ kind: 'player_goal', playerId: P1 }, ctx(uid(1)));
    expect(row).toMatchObject({
      id: uid(1),
      event_id: EVENT,
      club_id: CLUB,
      created_by: USER,
      side: 'own',
      type: 'goal',
      player_id: P1,
      related_player_id: null,
      rival_dorsal: null,
      period: 'first_half',
      clock_seconds: 65,
    });
  });

  it('tarjeta: type según la tarjeta elegida', () => {
    const y = buildMatchEventRow({ kind: 'card', card: 'yellow_card', playerId: P1 }, ctx(uid(2)));
    expect(y).toMatchObject({ side: 'own', type: 'yellow_card', player_id: P1 });
    const r = buildMatchEventRow({ kind: 'card', card: 'red_card', playerId: P1 }, ctx(uid(3)));
    expect(r.type).toBe('red_card');
  });

  it('cambio: player_id=SALE, related_player_id=ENTRA', () => {
    const row = buildMatchEventRow(
      { kind: 'substitution', playerOutId: P1, playerInId: P2 },
      ctx(uid(4)),
    );
    expect(row).toMatchObject({
      side: 'own',
      type: 'substitution',
      player_id: P1,
      related_player_id: P2,
    });
  });

  it('gol rival: side rival, dorsal, sin jugador', () => {
    const row = buildMatchEventRow({ kind: 'rival_goal', dorsal: 9 }, ctx(uid(5)));
    expect(row).toMatchObject({ side: 'rival', type: 'goal', rival_dorsal: 9, player_id: null });
  });

  // AUTOGOL: la fila es un gol del RIVAL (eso es lo que decide el marcador) con
  // autor NUESTRO. Sin dorsal: el CHECK `actor_by_side` no admite dos actores.
  it('autogol: side rival, jugador NUESTRO y sin dorsal', () => {
    const row = buildMatchEventRow({ kind: 'own_goal', playerId: P1 }, ctx(uid(6)));
    expect(row).toMatchObject({
      side: 'rival',
      type: 'goal',
      player_id: P1,
      rival_dorsal: null,
      related_player_id: null,
    });
  });

  // El que distingue de verdad: el autogol y el gol propio del MISMO jugador solo se
  // diferencian en el bando. Si alguien copiara la rama de `player_goal`, esto cae.
  it('el autogol NO es un gol propio: cambia el bando, no solo el actor', () => {
    const propio = buildMatchEventRow({ kind: 'player_goal', playerId: P1 }, ctx(uid(7)));
    const autogol = buildMatchEventRow({ kind: 'own_goal', playerId: P1 }, ctx(uid(7)));
    expect(propio.side).toBe('own');
    expect(autogol.side).toBe('rival');
    expect({ ...propio, side: 'rival' }).toEqual(autogol);
  });

  it('mismo ctx (mismo id/nowMs) → misma fila (pura, reproducible)', () => {
    const a = buildMatchEventRow({ kind: 'player_goal', playerId: P1 }, ctx(uid(1)));
    const b = buildMatchEventRow({ kind: 'player_goal', playerId: P1 }, ctx(uid(1)));
    expect(a).toEqual(b);
  });

  // ── PENALTI ───────────────────────────────────────────────────────────────
  // Sube a la paleta en vivo porque cambia el marcador y hay que apuntarlo en el
  // momento. Lo que lo hace distinto de un gol es que no se puede registrar sin el
  // RESULTADO: `isMatchGoal` cuenta el penalti solo si está marcado, así que una
  // fila sin `outcome` no se podría contar ni en un sentido ni en otro.
  it('el penalti propio lleva su resultado en metadata', () => {
    const row = buildMatchEventRow(
      { kind: 'penalty', playerId: P1, outcome: 'scored' },
      ctx(uid(8)),
    );
    expect(row).toMatchObject({
      side: 'own',
      type: 'penalty',
      player_id: P1,
      rival_dorsal: null,
      metadata: { outcome: 'scored' },
    });
  });

  it('un penalti MARCADO suma al marcador y uno parado no', () => {
    const marcado = buildMatchEventRow(
      { kind: 'penalty', playerId: P1, outcome: 'scored' },
      ctx(uid(9)),
    );
    const parado = buildMatchEventRow(
      { kind: 'penalty', playerId: P1, outcome: 'saved' },
      ctx(uid(10)),
    );
    // Se proyecta como lo hace la pantalla: side + type + outcome.
    expect(computeScore([{ side: marcado.side, type: marcado.type, outcome: 'scored' }])).toEqual({
      own: 1,
      rival: 0,
    });
    expect(computeScore([{ side: parado.side, type: parado.type, outcome: 'saved' }])).toEqual({
      own: 0,
      rival: 0,
    });
  });

  // El resultado tiene que SOBREVIVIR el viaje por la cola: la fila se guarda en
  // el almacén cifrado y se sube tal cual. Si `metadata` se perdiera al
  // serializar, el penalti llegaría al servidor sin resultado y dejaría de contar.
  it('el resultado sobrevive a serializar la fila (la cola la guarda en JSON)', () => {
    const row = buildMatchEventRow(
      { kind: 'penalty', playerId: P1, outcome: 'missed' },
      ctx(uid(11)),
    );
    expect(JSON.parse(JSON.stringify(row))).toEqual(row);
    expect(JSON.parse(JSON.stringify(row)).metadata.outcome).toBe('missed');
  });
});

/**
 * PUNTO 6 de la ronda de pruebas: la paleta en dos columnas, Propio – Rival (Jose,
 * 18 y 19-12-2026). Cada casilla nueva es una entrada de `QuickEntryInput`; aquí se
 * fija la FORMA de su fila, que es lo que decide el marcador, los contadores y si la
 * base la acepta.
 */
describe('buildMatchEventRow — las casillas nuevas de la paleta Propio – Rival', () => {
  it('tarjeta del rival: side rival, por dorsal, sin jugador', () => {
    const row = buildMatchEventRow(
      { kind: 'rival_card', card: 'red_card', dorsal: 5 },
      ctx(uid(20)),
    );
    expect(row).toMatchObject({
      side: 'rival',
      type: 'red_card',
      rival_dorsal: 5,
      player_id: null,
      related_player_id: null,
    });
  });

  it('penalti del rival: por dorsal y con su resultado; marcado suma al RIVAL', () => {
    const row = buildMatchEventRow(
      { kind: 'rival_penalty', dorsal: 10, outcome: 'scored' },
      ctx(uid(21)),
    );
    expect(row).toMatchObject({
      side: 'rival',
      type: 'penalty',
      rival_dorsal: 10,
      player_id: null,
      metadata: { outcome: 'scored' },
    });
    expect(computeScore([{ side: row.side, type: row.type, outcome: 'scored' }])).toEqual({
      own: 0,
      rival: 1,
    });
  });

  // El que pidió Jose: «sí al autogol del rival que nos suma: modélalo».
  it('autogol del RIVAL: gol NUESTRO, sin jugador, con el dorsal de quien lo metió', () => {
    const row = buildMatchEventRow({ kind: 'rival_own_goal', dorsal: 4 }, ctx(uid(22)));
    expect(row).toMatchObject({
      side: 'own',
      type: 'goal',
      player_id: null,
      related_player_id: null,
      rival_dorsal: 4,
      metadata: {},
    });
    expect(computeScore([{ side: row.side, type: row.type }])).toEqual({ own: 1, rival: 0 });
  });

  it('el autogol del rival y el gol del rival del MISMO dorsal solo difieren en el bando', () => {
    const suyo = buildMatchEventRow({ kind: 'rival_goal', dorsal: 4 }, ctx(uid(23)));
    const enSuPuerta = buildMatchEventRow({ kind: 'rival_own_goal', dorsal: 4 }, ctx(uid(23)));
    expect(suyo.side).toBe('rival');
    expect(enSuPuerta.side).toBe('own');
    expect({ ...suyo, side: 'own' }).toEqual(enSuPuerta);
  });

  it('córner: SIEMPRE fila nuestra, con su bando en corner_side', () => {
    const aFavor = buildMatchEventRow({ kind: 'corner', cornerSide: 'for' }, ctx(uid(24)));
    const enContra = buildMatchEventRow({ kind: 'corner', cornerSide: 'against' }, ctx(uid(25)));
    expect(aFavor).toMatchObject({
      side: 'own',
      type: 'corner',
      player_id: null,
      rival_dorsal: null,
      metadata: { corner_side: 'for' },
    });
    expect(enContra).toMatchObject({ side: 'own', metadata: { corner_side: 'against' } });
  });

  it('falta: la comete nuestro jugador, o la del rival es una RECIBIDA sin receptor', () => {
    const nuestra = buildMatchEventRow({ kind: 'foul_committed', playerId: P1 }, ctx(uid(26)));
    const delRival = buildMatchEventRow({ kind: 'rival_foul' }, ctx(uid(27)));
    expect(nuestra).toMatchObject({
      side: 'own',
      type: 'foul',
      player_id: P1,
      metadata: { foul_kind: 'committed' },
    });
    expect(delRival).toMatchObject({
      side: 'own',
      type: 'foul',
      player_id: null,
      rival_dorsal: null,
      metadata: { foul_kind: 'received' },
    });
  });

  it('fuera de juego: de nuestro jugador, o del rival SIN dorsal', () => {
    const nuestro = buildMatchEventRow({ kind: 'offside', playerId: P1 }, ctx(uid(28)));
    const delRival = buildMatchEventRow({ kind: 'rival_offside' }, ctx(uid(29)));
    expect(nuestro).toMatchObject({
      side: 'own',
      type: 'offside',
      player_id: P1,
      rival_dorsal: null,
    });
    expect(delRival).toMatchObject({
      side: 'rival',
      type: 'offside',
      player_id: null,
      rival_dorsal: null,
    });
  });

  /**
   * Ninguna casilla puede producir una fila que la base rechace: en la cola eso es
   * un evento `failed` en mitad del partido. El predicado es una COPIA en TS de las
   * cuatro formas del CHECK `match_events_actor_by_side` (mig 20261134000000); la
   * verdad es la del SQL y la mide la pgTAP `el_autogol_del_rival_nos_suma.sql`, que
   * inserta las filas de un toque. Esta copia sirve para lo que la pgTAP no ve: que
   * cada entrada de la paleta, y no solo las que alguien eligió probar, cae dentro.
   */
  it('TODAS las casillas producen una fila que cumple actor_by_side', () => {
    const cumple = (r: QueuedMatchEventRow) =>
      (r.side === 'own' && r.rival_dorsal == null) ||
      (r.side === 'rival' && r.player_id == null && r.related_player_id == null) ||
      (r.side === 'rival' &&
        r.type === 'goal' &&
        r.player_id != null &&
        r.rival_dorsal == null &&
        r.related_player_id == null) ||
      (r.side === 'own' &&
        r.type === 'goal' &&
        r.player_id == null &&
        r.related_player_id == null &&
        r.rival_dorsal != null);
    const entradas: QuickEntryInput[] = [
      { kind: 'player_goal', playerId: P1 },
      { kind: 'card', card: 'yellow_card', playerId: P1 },
      { kind: 'substitution', playerOutId: P1, playerInId: P2 },
      { kind: 'rival_goal', dorsal: 9 },
      { kind: 'own_goal', playerId: P1 },
      { kind: 'penalty', playerId: P1, outcome: 'saved' },
      { kind: 'rival_card', card: 'yellow_card', dorsal: 3 },
      { kind: 'rival_penalty', dorsal: 3, outcome: 'missed' },
      { kind: 'rival_own_goal', dorsal: 3 },
      { kind: 'corner', cornerSide: 'against' },
      { kind: 'foul_committed', playerId: P1 },
      { kind: 'rival_foul' },
      { kind: 'offside', playerId: P1 },
      { kind: 'rival_offside' },
    ];
    for (const e of entradas) {
      expect(cumple(buildMatchEventRow(e, ctx(uid(30)))), e.kind).toBe(true);
    }
    // Denominador: una entrada por CADA `kind` de la unión. El `Record` lo exige el
    // typecheck — un `kind` nuevo sin su clave aquí no compila —, y el aserto exige
    // que la lista de arriba lo pruebe.
    const TODOS: Record<QuickEntryInput['kind'], true> = {
      player_goal: true,
      card: true,
      substitution: true,
      rival_goal: true,
      own_goal: true,
      penalty: true,
      rival_card: true,
      rival_penalty: true,
      rival_own_goal: true,
      corner: true,
      foul_committed: true,
      rival_foul: true,
      offside: true,
      rival_offside: true,
    };
    expect(new Set(entradas.map((e) => e.kind))).toEqual(new Set(Object.keys(TODOS)));
  });
});

describe('cola: transiciones puras', () => {
  const row1 = buildMatchEventRow({ kind: 'player_goal', playerId: P1 }, ctx(uid(1)));
  const row2 = buildMatchEventRow({ kind: 'card', card: 'yellow_card', playerId: P2 }, ctx(uid(2)));

  it('enqueue añade pending; re-enqueue del mismo id NO duplica (idempotente)', () => {
    let q: EventQueue = EMPTY_QUEUE;
    q = enqueueEvent(q, row1);
    q = enqueueEvent(q, row1); // doble toque / re-carga
    expect(q).toHaveLength(1);
    expect(q[0]!.status).toBe('pending');
    expect(countPending(q)).toBe(1);
  });

  it('ok → uploaded (NO se borra hasta confirmar en servidor)', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = applyDrainResult(q, row1.id, { kind: 'ok' });
    expect(q).toHaveLength(1);
    expect(q[0]!.status).toBe('uploaded');
    expect(hasUnconfirmed(q)).toBe(true);
    expect(overlayRows(q)).toHaveLength(1); // uploaded sí superpone
  });

  it('permanent → failed con motivo; NO cuenta en overlay (marcador)', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = applyDrainResult(q, row1.id, { kind: 'permanent', error: 'forbidden' });
    expect(q[0]!.status).toBe('failed');
    expect(q[0]!.failure).toBe('forbidden');
    expect(countFailed(q)).toBe(1);
    expect(overlayRows(q)).toHaveLength(0);
    expect(failedEntries(q)).toHaveLength(1);
  });

  it('transient → sigue pending; al superar el tope → failed', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    for (let i = 0; i < MAX_DRAIN_ATTEMPTS - 1; i++) {
      q = applyDrainResult(q, row1.id, { kind: 'transient' });
      expect(q[0]!.status).toBe('pending');
    }
    q = applyDrainResult(q, row1.id, { kind: 'transient' }); // intento nº MAX
    expect(q[0]!.status).toBe('failed');
    expect(q[0]!.failure).toBe('generic');
  });

  it('prune quita SOLO los uploaded confirmados en servidor; pending/failed quedan', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = enqueueEvent(q, row2);
    q = applyDrainResult(q, row1.id, { kind: 'ok' }); // row1 uploaded
    // row2 sigue pending; el servidor confirma row1.
    q = pruneConfirmed(q, new Set([row1.id]));
    expect(q).toHaveLength(1);
    expect(q[0]!.row.id).toBe(row2.id);
    expect(q[0]!.status).toBe('pending');
  });

  it('prune NO borra un failed aunque aparezca por id (se conserva el aviso)', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = applyDrainResult(q, row1.id, { kind: 'permanent', error: 'forbidden' });
    q = pruneConfirmed(q, new Set([row1.id]));
    expect(q).toHaveLength(1);
    expect(q[0]!.status).toBe('failed');
  });

  it('resetFailedToPending reencola los fallidos para reintento manual', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = applyDrainResult(q, row1.id, { kind: 'permanent', error: 'forbidden' });
    q = resetFailedToPending(q);
    expect(q[0]!.status).toBe('pending');
    expect(q[0]!.attempts).toBe(0);
    expect(q[0]!.failure).toBeUndefined();
  });

  // DESCARTE. Antes el reintento era la unica salida de una fila rechazada, y para un
  // rechazo PERMANENTE (RLS, CHECK, un jugador que no estaba en el equipo ese dia)
  // reintentar no la arregla: se quedaba en la cola para siempre.
  it('dropFailedEntry se lleva la rechazada', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = applyDrainResult(q, row1.id, { kind: 'permanent', error: 'player_not_in_team' });
    q = dropFailedEntry(q, row1.id);
    expect(q).toHaveLength(0);
  });

  // Lo que hace que esto NO pueda perder un evento que iba a entrar.
  it('dropFailedEntry NO toca una pendiente, ni con el id correcto', () => {
    const q = enqueueEvent(EMPTY_QUEUE, row1);
    expect(q[0]!.status).toBe('pending');
    expect(dropFailedEntry(q, row1.id)).toHaveLength(1);
  });

  it('dropFailedEntry NO toca una ya subida (esa la poda pruneConfirmed)', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = applyDrainResult(q, row1.id, { kind: 'ok' });
    expect(q[0]!.status).toBe('uploaded');
    expect(dropFailedEntry(q, row1.id)).toHaveLength(1);
  });

  it('dropFailedEntry solo se lleva la del id pedido', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = enqueueEvent(q, row2);
    q = applyDrainResult(q, row1.id, { kind: 'permanent', error: 'forbidden' });
    q = applyDrainResult(q, row2.id, { kind: 'permanent', error: 'forbidden' });
    q = dropFailedEntry(q, row1.id);
    expect(q).toHaveLength(1);
    expect(q[0]!.row.id).toBe(row2.id);
  });

  it('un id que no esta en la cola no cambia nada', () => {
    let q = enqueueEvent(EMPTY_QUEUE, row1);
    q = applyDrainResult(q, row1.id, { kind: 'permanent', error: 'forbidden' });
    expect(dropFailedEntry(q, 'no-existe')).toHaveLength(1);
  });
});

describe('upsertMatchEventFromClient (primitivo de subida idempotente)', () => {
  const row = buildMatchEventRow({ kind: 'player_goal', playerId: P1 }, ctx(uid(1)));

  it('subida ok', async () => {
    const m = makeClient();
    const r = await upsertMatchEventFromClient(m.client, row);
    expect(r.ok).toBe(true);
    expect(m.rows.get(row.id)).toEqual(row);
  });

  it('subir DOS veces el mismo id = un solo evento (onConflict id, ignoreDuplicates)', async () => {
    const m = makeClient();
    await upsertMatchEventFromClient(m.client, row);
    await upsertMatchEventFromClient(m.client, row); // reintento tras "no sé si subió"
    expect(m.calls).toBe(2);
    expect(m.rows.size).toBe(1); // el 2º es no-op
  });

  it('error de Postgres 42501 → permanente/forbidden (RLS rechaza)', async () => {
    const m = makeClient({ returnCode: '42501' });
    const r = await upsertMatchEventFromClient(m.client, row);
    expect(r).toEqual({ ok: false, permanent: true, error: 'forbidden' });
  });

  it('CHECK de jugador → permanente/player_not_in_team', async () => {
    const m = makeClient({ returnMessage: 'player_not_in_team_at_event' });
    const r = await upsertMatchEventFromClient(m.client, row);
    expect(r).toMatchObject({ ok: false, permanent: true, error: 'player_not_in_team' });
  });

  it('excepción de red (LANZADA) → transitorio (reintentable)', async () => {
    const m = makeClient({ throwErr: true });
    const r = await upsertMatchEventFromClient(m.client, row);
    expect(r).toEqual({ ok: false, permanent: false, error: 'generic' });
  });
});

describe('drenado en orden con AISLAMIENTO (un fallo no bloquea a los demás)', () => {
  it('A rechazada (permanente) → failed; B y C se suben igual', async () => {
    const rowA = buildMatchEventRow({ kind: 'player_goal', playerId: P1 }, ctx(uid(1)));
    const rowB = buildMatchEventRow({ kind: 'card', card: 'yellow_card', playerId: P2 }, ctx(uid(2)));
    const rowC = buildMatchEventRow({ kind: 'rival_goal', dorsal: 7 }, ctx(uid(3)));
    let q = enqueueEvent(EMPTY_QUEUE, rowA);
    q = enqueueEvent(q, rowB);
    q = enqueueEvent(q, rowC);

    // A va contra un cliente que la rechaza (RLS); B y C contra uno que acepta.
    const reject = makeClient({ returnCode: '42501' });
    const accept = makeClient();

    for (const entry of pendingForDrain(q)) {
      const target = entry.row.id === rowA.id ? reject : accept;
      const out = await upsertMatchEventFromClient(target.client, entry.row);
      q = applyDrainResult(
        q,
        entry.row.id,
        out.ok
          ? { kind: 'ok' }
          : out.permanent
            ? { kind: 'permanent', error: out.error }
            : { kind: 'transient' },
      );
    }

    expect(q.find((e) => e.row.id === rowA.id)!.status).toBe('failed');
    expect(q.find((e) => e.row.id === rowB.id)!.status).toBe('uploaded');
    expect(q.find((e) => e.row.id === rowC.id)!.status).toBe('uploaded');
    expect(accept.rows.size).toBe(2); // B y C subidas pese al fallo de A
  });
});
