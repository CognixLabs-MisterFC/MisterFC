'use client';

/**
 * F7.9 — Línea de tiempo EDITABLE.
 *
 * Lista cronológica de TODOS los eventos del partido (propios y rival). Cuatro
 * operaciones — borrar, cambiar el minuto, cambiar el jugador/dorsal y añadir un
 * evento olvidado — que mutan `match_events` vía server actions. NO hay estado
 * paralelo: tras cada edición se refresca y minutos (7.8), marcador/penaltis
 * (7.7c), contadores (7.4b) y expulsiones (7.3) se REDERIVAN de los eventos (todo
 * sobrevive a F5). La validación de estados imposibles (motor puro
 * `findTimelineIssues`) AVISA sin bloquear (spec 7.9).
 *
 * Accesible en vivo y tras finalizar (status 'live' o 'closed').
 */

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  clockSecondsAt,
  currentPeriod,
  displayMinute,
  findTimelineIssues,
  CORNER_SIDES,
  FOUL_KINDS,
  PENALTY_OUTCOMES,
  TIMELINE_ADD_TYPES,
  isOwnGoal,
  isRivalOwnGoal,
  rivalActorLabel,
  canBeOwnGoal,
  type ClockPeriod,
  type TimelineIssue,
} from '@misterfc/core';
import { Button } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import type { TimelineEntry, RosterPlayer } from '../queries';
import {
  addMatchEvent,
  deleteMatchEvent,
  updateMatchEventActor,
  updateMatchEventMinute,
} from '../actions';

type Props = {
  eventId: string;
  matchStatus: 'not_started' | 'live' | 'closed';
  timeline: TimelineEntry[];
  rosterPlayers: RosterPlayer[];
  periods: ClockPeriod[];
  absentIds: string[];
};

/** Tipos que NO se dan de alta a mano (tienen su propia UI/derivación). F14H
 *  saca la SUSTITUCIÓN de aquí (ahora sí se mete a mano: SALE → ENTRA), para que
 *  los minutos jugados salgan bien al reconstruir un partido después. */
const NON_ADDABLE = new Set(['formation_change', 'shootout_penalty']);

function minuteOf(e: TimelineEntry): number {
  return e.displayMinute ?? Math.floor(e.clockSeconds / 60);
}

export function TimelineEditor({
  eventId,
  matchStatus,
  timeline,
  rosterPlayers,
  periods,
  absentIds,
}: Props) {
  const t = useTranslations('partido_directo');
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // Caja de altura fija con scroll: mantener visible el evento más RECIENTE
  // (la línea va en orden ascendente → el más nuevo queda abajo). Al montar y
  // cuando la lista CRECE (se añade un evento), bajamos al fondo. En borrados o
  // ediciones (la longitud no aumenta) no forzamos scroll.
  const listRef = useRef<HTMLOListElement | null>(null);
  const prevLenRef = useRef(0);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (timeline.length >= prevLenRef.current) {
      el.scrollTop = el.scrollHeight;
    }
    prevLenRef.current = timeline.length;
  }, [timeline.length]);

  // Estados imposibles (avisar, no romper): se calculan sobre la línea actual.
  const issues = useMemo<TimelineIssue[]>(
    () =>
      findTimelineIssues(
        timeline.map((e) => ({
          id: e.id,
          side: e.side,
          type: e.type,
          playerId: e.playerId,
          relatedPlayerId: e.relatedPlayerId,
          clockSeconds: e.clockSeconds,
        })),
        { absentIds },
      ),
    [timeline, absentIds],
  );
  const issuesByEvent = useMemo(() => {
    const m = new Map<string, TimelineIssue[]>();
    for (const i of issues) {
      const arr = m.get(i.eventId) ?? [];
      arr.push(i);
      m.set(i.eventId, arr);
    }
    return m;
  }, [issues]);

  // Minuto sugerido para el alta: el reloj actual plegado (sin tictac).
  const defaultMinute = useMemo(() => {
    const cur = currentPeriod(periods);
    const nowMs = cur?.running && cur.lastStartedAt ? Date.parse(cur.lastStartedAt) : 0;
    return displayMinute(clockSecondsAt(periods, nowMs));
  }, [periods]);

  const rosterLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of rosterPlayers) {
      m.set(p.playerId, p.dorsal != null ? `${p.dorsal} · ${p.label}` : p.label);
    }
    return m;
  }, [rosterPlayers]);

  if (matchStatus === 'not_started') return null;

  const run = (fn: () => Promise<{ error?: string; success?: boolean }>) => {
    setPending(true);
    setError(null);
    void fn()
      .then((res) => {
        if (res.error) setError(res.error);
        else {
          setEditingId(null);
          setAdding(false);
          startTransition(() => router.refresh());
        }
      })
      .finally(() => setPending(false));
  };

  // F14H — MODO CADENA: el alta NO cierra el formulario al enviar. Refresca la
  // lista, devuelve el resultado y deja que el AddEventForm se resetee para el
  // siguiente evento (minuto+1, mismo tipo/bando, jugador limpio). Meter 20 seguidos
  // sin reabrir. (El resto de operaciones —editar/borrar— siguen usando `run`.)
  const runAdd = (
    fn: () => Promise<{ error?: string; success?: boolean }>,
  ): Promise<{ error?: string; success?: boolean }> => {
    setPending(true);
    setError(null);
    return fn()
      .then((res) => {
        if (res.error) setError(res.error);
        else startTransition(() => router.refresh());
        return res;
      })
      .finally(() => setPending(false));
  };

  function describe(e: TimelineEntry): string {
    switch (e.type) {
      case 'substitution':
        return t('timeline.sub_arrow', {
          out: e.playerLabel ?? '—',
          in: e.relatedPlayerLabel ?? '—',
        });
      case 'formation_change':
        return t('formation_change_event', {
          from: e.formationFrom ?? '—',
          to: e.formationTo ?? '—',
        });
      case 'foul':
        return `${t('event.foul')} · ${t(e.foulKind === 'received' ? 'foul_received' : 'foul_committed')}`;
      case 'corner':
        return `${t('event.corner')} · ${t(e.cornerSide === 'against' ? 'event.corner_against' : 'event.corner_for')}`;
      case 'penalty':
        return `${t('event.penalty')}${e.outcome ? ` · ${t(`penalty_outcome.${e.outcome}`)}` : ''}`;
      case 'shootout_penalty':
        return `${t('timeline.shootout')}${e.outcome ? ` · ${t(`shootout_outcome.${e.outcome}`)}` : ''}`;
      default:
        return t(`event.${e.type}`);
    }
  }

  function actorText(e: TimelineEntry): string | null {
    // AUTOGOL: un gol del rival con jugador NUESTRO. Va con su nombre, no con un
    // dorsal que no existe. La regla la pone core (`isOwnGoal`), no esta pantalla.
    if (isOwnGoal({ side: e.side, type: e.type, playerId: e.playerId })) {
      const quien = e.playerId ? (rosterLabel.get(e.playerId) ?? e.playerLabel) : null;
      return `${t('own_goal')} · ${quien ?? '—'}`;
    }
    // Y el ESPEJO (mig 20261134000000): gol NUESTRO metido por uno del rival en su
    // puerta. Va con su dorsal, no con un «—» de jugador nuestro que no hay.
    if (
      isRivalOwnGoal({
        side: e.side,
        type: e.type,
        playerId: e.playerId,
        rivalDorsal: e.rivalDorsal,
      })
    ) {
      return `${t('own_goal')} · ${rivalActorLabel(e.rivalDorsal)}`;
    }
    if (e.side === 'rival') return e.rivalDorsal != null ? `#${e.rivalDorsal}` : null;
    if (e.playerId) return rosterLabel.get(e.playerId) ?? e.playerLabel ?? null;
    return null;
  }

  return (
    <div className="rounded-lg border border-border bg-card/30 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('timeline.title')}{' '}
          <span className="text-muted-foreground/70">
            {t('timeline.count', { n: timeline.length })}
          </span>
        </p>
        <Button
          type="button"
          size="sm"
          variant={adding ? 'secondary' : 'outline'}
          onClick={() => {
            setAdding((v) => !v);
            setEditingId(null);
            setError(null);
          }}
        >
          {adding ? (
            <>
              <X className="size-4" aria-hidden /> {t('timeline.add_cancel')}
            </>
          ) : (
            <>
              <Plus className="size-4" aria-hidden /> {t('timeline.add')}
            </>
          )}
        </Button>
      </div>

      {error && (
        <p className="mb-2 rounded-md bg-red-500/10 px-2 py-1 text-xs text-red-600 dark:text-red-400">
          {t('timeline.error')}: {error}
        </p>
      )}

      {issues.length > 0 && (
        <div className="mb-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
          <span className="inline-flex items-center gap-1 font-medium">
            <AlertTriangle className="size-3" aria-hidden />
            {t('timeline.issues_title', { n: issues.length })}
          </span>
        </div>
      )}

      {adding && (
        <AddEventForm
          eventId={eventId}
          rosterPlayers={rosterPlayers}
          defaultMinute={defaultMinute}
          pending={pending}
          onSubmit={(input) => runAdd(() => addMatchEvent(input))}
        />
      )}

      {timeline.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('timeline.empty')}</p>
      ) : (
        <ol
          ref={listRef}
          className="flex max-h-[22rem] flex-col overflow-y-auto"
        >
          {timeline.map((e) => {
            const evIssues = issuesByEvent.get(e.id) ?? [];
            const isEditing = editingId === e.id;
            const actor = actorText(e);
            return (
              <li
                key={e.id}
                className={cn(
                  'border-b border-border/40 py-1.5 last:border-0',
                  e.side === 'rival' && 'opacity-90',
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="w-12 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                    {t('clock_minute', { minute: minuteOf(e) })}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded px-1 text-[10px] uppercase',
                      e.side === 'own'
                        ? 'bg-primary/15 text-primary'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {t(e.side === 'own' ? 'timeline.side_own' : 'timeline.side_rival')}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {describe(e)}
                    {actor && (
                      <span className="ml-1 text-muted-foreground">· {actor}</span>
                    )}
                  </span>
                  {evIssues.length > 0 && (
                    <span
                      className="shrink-0 text-amber-600 dark:text-amber-400"
                      title={evIssues.map((i) => t(`timeline.issue.${i.code}`)).join(' · ')}
                    >
                      <AlertTriangle className="size-3.5" aria-hidden />
                    </span>
                  )}
                  <button
                    type="button"
                    className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setEditingId(isEditing ? null : e.id);
                      setAdding(false);
                      setError(null);
                    }}
                    aria-label={t('timeline.edit')}
                  >
                    <Pencil className="size-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    className="shrink-0 rounded p-1 text-muted-foreground hover:text-red-600 disabled:opacity-50"
                    onClick={() => {
                      if (window.confirm(t('timeline.confirm_delete'))) {
                        run(() => deleteMatchEvent({ event_id: eventId, id: e.id }));
                      }
                    }}
                    aria-label={t('timeline.delete')}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>

                {isEditing && (
                  <EditRow
                    entry={e}
                    eventId={eventId}
                    rosterPlayers={rosterPlayers}
                    pending={pending}
                    onMinute={(minute) =>
                      run(() =>
                        updateMatchEventMinute({
                          event_id: eventId,
                          id: e.id,
                          display_minute: minute,
                        }),
                      )
                    }
                    onActor={(patch) =>
                      run(() => updateMatchEventActor({ event_id: eventId, id: e.id, ...patch }))
                    }
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}

      <p className="mt-2 text-[11px] leading-tight text-muted-foreground">
        {t('timeline.hint')}
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Edición inline de una fila: minuto + actor (jugador / dorsal / sustitución).
// ─────────────────────────────────────────────────────────────────────────────

function EditRow({
  entry,
  rosterPlayers,
  pending,
  onMinute,
  onActor,
}: {
  entry: TimelineEntry;
  eventId: string;
  rosterPlayers: RosterPlayer[];
  pending: boolean;
  onMinute: (minute: number) => void;
  onActor: (patch: {
    player_id?: string;
    related_player_id?: string;
    rival_dorsal?: number;
  }) => void;
}) {
  const t = useTranslations('partido_directo');
  const [minute, setMinute] = useState<number>(minuteOf(entry));
  const [playerId, setPlayerId] = useState<string>(entry.playerId ?? '');
  const [relatedId, setRelatedId] = useState<string>(entry.relatedPlayerId ?? '');
  const [dorsal, setDorsal] = useState<string>(
    entry.rivalDorsal != null ? String(entry.rivalDorsal) : '',
  );

  const isRival = entry.side === 'rival';
  const isSub = entry.type === 'substitution';
  // Un GOL del rival puede ser un autogol: ofrece las DOS cosas (dorsal y jugador
  // nuestro), y core apaga la que sale, así que la fila nunca acaba con dos actores.
  const rivalGoal = canBeOwnGoal(entry);
  // Eventos propios con jugador asignable (no por ubicación ni de equipo/táctica).
  const ownHasPlayer =
    (entry.side === 'own' &&
      !['corner', 'offside', 'shot', 'formation_change'].includes(entry.type)) ||
    rivalGoal;

  return (
    <div className="mt-2 flex flex-wrap items-end gap-2 rounded-md bg-background/60 p-2">
      <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
        <span>{t('timeline.field_minute')}</span>
        <input
          type="number"
          min={0}
          max={130}
          value={minute}
          onChange={(ev) => setMinute(Number(ev.target.value))}
          className="w-20 rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
        />
      </label>

      {ownHasPlayer && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>
            {isSub
              ? t('timeline.field_player_out')
              : rivalGoal
                ? t('own_goal')
                : t('timeline.field_player')}
          </span>
          <select
            value={playerId}
            onChange={(ev) => setPlayerId(ev.target.value)}
            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          >
            <option value="">—</option>
            {rosterPlayers.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.dorsal != null ? `${p.dorsal} · ${p.label}` : p.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {isSub && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>{t('timeline.field_player_in')}</span>
          <select
            value={relatedId}
            onChange={(ev) => setRelatedId(ev.target.value)}
            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          >
            <option value="">—</option>
            {rosterPlayers.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.dorsal != null ? `${p.dorsal} · ${p.label}` : p.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {isRival && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>{t('timeline.field_dorsal')}</span>
          <input
            type="number"
            min={1}
            max={99}
            value={dorsal}
            onChange={(ev) => setDorsal(ev.target.value)}
            className="w-20 rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          />
        </label>
      )}

      <div className="flex gap-1.5">
        {minute !== minuteOf(entry) && (
          <Button type="button" size="sm" disabled={pending} onClick={() => onMinute(minute)}>
            {t('timeline.save_minute')}
          </Button>
        )}
        {ownHasPlayer && playerId && playerId !== (entry.playerId ?? '') && (
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => onActor({ player_id: playerId })}
          >
            {t('timeline.save_player')}
          </Button>
        )}
        {isSub && relatedId && relatedId !== (entry.relatedPlayerId ?? '') && (
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => onActor({ related_player_id: relatedId })}
          >
            {t('timeline.save_player_in')}
          </Button>
        )}
        {isRival && dorsal && Number(dorsal) !== entry.rivalDorsal && (
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => onActor({ rival_dorsal: Number(dorsal) })}
          >
            {t('timeline.save_dorsal')}
          </Button>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Alta de un evento olvidado.
// ─────────────────────────────────────────────────────────────────────────────

export type AddInput = {
  event_id: string;
  id: string;
  side: 'own' | 'rival';
  type: string;
  display_minute: number;
  player_id?: string;
  related_player_id?: string;
  rival_dorsal?: number;
  outcome?: string;
  foul_kind?: string;
  corner_side?: string;
};

// F14H — exportado para reusarlo en la superficie de ENTRADA RÁPIDA (misma forma,
// mismas reglas). Devuelve el resultado para encadenar altas sin cerrar el form.
export function AddEventForm({
  eventId,
  rosterPlayers,
  defaultMinute,
  pending,
  onSubmit,
}: {
  eventId: string;
  rosterPlayers: RosterPlayer[];
  defaultMinute: number;
  pending: boolean;
  onSubmit: (input: AddInput) => Promise<{ error?: string; success?: boolean }>;
}) {
  const t = useTranslations('partido_directo');
  const [type, setType] = useState<string>('goal');
  const [side, setSide] = useState<'own' | 'rival'>('own');
  const [minute, setMinute] = useState<number>(defaultMinute);
  const [playerId, setPlayerId] = useState<string>('');
  const [playerInId, setPlayerInId] = useState<string>('');
  const [dorsal, setDorsal] = useState<string>('');
  const [outcome, setOutcome] = useState<string>('scored');
  const [foulKind, setFoulKind] = useState<string>('committed');
  const [cornerSide, setCornerSide] = useState<string>('for');
  const [ownGoal, setOwnGoal] = useState<boolean>(false);
  const minuteRef = useRef<HTMLInputElement | null>(null);

  const addable = TIMELINE_ADD_TYPES.filter((ty) => !NON_ADDABLE.has(ty));

  // Reglas de UI por tipo (espejo de addTimelineEventSchema).
  const isSub = type === 'substitution';
  const teamEvent = type === 'foul' || type === 'corner'; // siempre 'own'
  const sideHidden = teamEvent || isSub; // sub y evento de equipo → siempre 'own'
  const effectiveSide: 'own' | 'rival' = sideHidden ? 'own' : side;
  const assistOnlyOwn = type === 'assist';
  const ownByLocation = type === 'offside' || type === 'shot' || type === 'corner';
  // AUTOGOL: un gol del rival marcado por los nuestros. Cambia a QUIÉN se pide —
  // jugador en vez de dorsal—, no el bando: la fila sigue siendo del rival, que es
  // lo que hace que cuente en su marcador sin que nada más tenga que enterarse.
  const puedeSerAutogol = canBeOwnGoal({ side: effectiveSide, type });
  const isOwnGoalEntry = puedeSerAutogol && ownGoal;
  // needsPlayer: actor propio, o el jugador que SALE en la sustitución.
  const needsPlayer =
    (effectiveSide === 'own' && !ownByLocation && type !== 'corner') || isOwnGoalEntry;
  const needsDorsal = effectiveSide === 'rival' && !isOwnGoalEntry;

  const canSubmit =
    minute >= 0 &&
    (isSub
      ? !!playerId && !!playerInId && playerId !== playerInId
      : type === 'corner' ||
        ((needsPlayer ? !!playerId : true) && (needsDorsal ? !!dorsal : true)));

  const submit = async () => {
    const input: AddInput = {
      event_id: eventId,
      id: crypto.randomUUID(),
      side: effectiveSide,
      type,
      display_minute: minute,
    };
    if (needsPlayer && playerId) input.player_id = playerId; // actor / SALE
    if (isSub && playerInId) input.related_player_id = playerInId; // ENTRA
    if (needsDorsal && dorsal) input.rival_dorsal = Number(dorsal);
    if (type === 'penalty') input.outcome = outcome;
    if (type === 'foul') input.foul_kind = foulKind;
    if (type === 'corner') input.corner_side = cornerSide;

    const res = await onSubmit(input);
    // F14H — MODO CADENA: si el alta va bien, resetear y quedar listo para el
    // siguiente. Conservar TIPO y BANDO (suelen repetirse); subir el minuto +1
    // (editable); limpiar jugadores/dorsal y las opciones del tipo. Foco al minuto.
    if (res?.success) {
      setMinute((m) => m + 1);
      setPlayerId('');
      setPlayerInId('');
      setDorsal('');
      setOutcome('scored');
      setFoulKind('committed');
      setCornerSide('for');
      // «En propia» se apaga siempre, al revés que tipo y bando: dos autogoles
      // seguidos no existen, y una casilla olvidada encendida convertiría el
      // siguiente gol del rival en un autogol de uno de nuestros críos.
      setOwnGoal(false);
      minuteRef.current?.focus();
    }
  };

  return (
    <div className="mb-3 flex flex-wrap items-end gap-2 rounded-md border border-border bg-background/60 p-2">
      <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
        <span>{t('timeline.field_type')}</span>
        <select
          value={type}
          onChange={(ev) => {
            const next = ev.target.value;
            setType(next);
            if (next === 'assist') setSide('own');
          }}
          className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
        >
          {addable.map((ty) => (
            <option key={ty} value={ty}>
              {t(`event.${ty}`)}
            </option>
          ))}
        </select>
      </label>

      {!sideHidden && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>{t('timeline.field_side')}</span>
          <select
            value={side}
            disabled={assistOnlyOwn}
            onChange={(ev) => setSide(ev.target.value as 'own' | 'rival')}
            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground disabled:opacity-50"
          >
            <option value="own">{t('timeline.side_own')}</option>
            {!assistOnlyOwn && <option value="rival">{t('timeline.side_rival')}</option>}
          </select>
        </label>
      )}

      <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
        <span>{t('timeline.field_minute')}</span>
        <input
          ref={minuteRef}
          type="number"
          min={0}
          max={130}
          value={minute}
          onChange={(ev) => setMinute(Number(ev.target.value))}
          className="w-20 rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
        />
      </label>

      {needsPlayer && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>
            {isOwnGoalEntry
              ? t('own_goal')
              : t(isSub ? 'timeline.field_player_out' : 'timeline.field_player')}
          </span>
          <select
            value={playerId}
            onChange={(ev) => setPlayerId(ev.target.value)}
            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          >
            <option value="">—</option>
            {rosterPlayers.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.dorsal != null ? `${p.dorsal} · ${p.label}` : p.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {isSub && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>{t('timeline.field_player_in')}</span>
          <select
            value={playerInId}
            onChange={(ev) => setPlayerInId(ev.target.value)}
            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          >
            <option value="">—</option>
            {rosterPlayers.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.dorsal != null ? `${p.dorsal} · ${p.label}` : p.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {puedeSerAutogol && (
        <label className="flex items-center gap-1.5 self-end pb-1 text-[11px] text-muted-foreground">
          <input
            type="checkbox"
            checked={ownGoal}
            onChange={(ev) => setOwnGoal(ev.target.checked)}
            className="size-3.5 accent-primary"
          />
          <span>{t('own_goal')}</span>
        </label>
      )}

      {needsDorsal && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>{t('timeline.field_dorsal')}</span>
          <input
            type="number"
            min={1}
            max={99}
            value={dorsal}
            onChange={(ev) => setDorsal(ev.target.value)}
            className="w-20 rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          />
        </label>
      )}

      {type === 'penalty' && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>{t('timeline.field_outcome')}</span>
          <select
            value={outcome}
            onChange={(ev) => setOutcome(ev.target.value)}
            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          >
            {PENALTY_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {t(`penalty_outcome.${o}`)}
              </option>
            ))}
          </select>
        </label>
      )}

      {type === 'foul' && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>{t('timeline.field_foul_kind')}</span>
          <select
            value={foulKind}
            onChange={(ev) => setFoulKind(ev.target.value)}
            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          >
            {FOUL_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(k === 'received' ? 'foul_received' : 'foul_committed')}
              </option>
            ))}
          </select>
        </label>
      )}

      {type === 'corner' && (
        <label className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          <span>{t('timeline.field_corner_side')}</span>
          <select
            value={cornerSide}
            onChange={(ev) => setCornerSide(ev.target.value)}
            className="rounded-md border border-border bg-background px-1.5 py-0.5 text-sm text-foreground"
          >
            {CORNER_SIDES.map((s) => (
              <option key={s} value={s}>
                {t(s === 'against' ? 'event.corner_against' : 'event.corner_for')}
              </option>
            ))}
          </select>
        </label>
      )}

      <Button type="button" size="sm" disabled={pending || !canSubmit} onClick={submit}>
        <Plus className="size-4" aria-hidden /> {t('timeline.add_submit')}
      </Button>
    </div>
  );
}
