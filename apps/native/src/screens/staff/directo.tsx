import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import {
  adjustClockFromClient,
  buildMatchEventRow,
  canFinishMatch,
  clockSecondsAt,
  computeScore,
  deriveLiveSquad,
  getLiveSquadInputsFromClient,
  isOwnGoal,
  isRivalOwnGoal,
  rivalActorLabel,
  currentPeriod,
  addMatchEventFromClient,
  deleteMatchEventFromClient,
  endPeriodFromClient,
  eventEditAvailability,
  eventScopedCacheKey,
  finishMatchFromClient,
  getLineupForEventFromClient,
  getMatchDetailFromClient,
  getPlayerStatsInputsFromClient,
  isAtBreak,
  isClockRunning,
  matchHasStarted,
  matchPhase,
  mergeLiveEvents,
  nextPeriodAfter,
  pauseClockFromClient,
  reopenMatchFromClient,
  resumeClockFromClient,
  startMatchFromClient,
  startNextPeriodFromClient,
  updateMatchEventActorFromClient,
  updateMatchEventMinuteFromClient,
  userCanRecordMatchFromClient,
  type ClockPeriod,
  type ClockWriteError,
  type DetailEvent,
  type EventEditOutcome,
  type LineupRosterPlayer,
  type LiveSquadInputs,
  type MatchDetail,
  type Sub,
  type PeriodKind,
  type QuickEntryInput,
  periodLabelKey,
  phaseShowsMinute,
  playerStatsEventsWithQueue,
  type PlayerStatsInputs,
} from '@misterfc/core';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { EventEditSheet, editErrorKeyFor } from '@/directo/event-edit-sheet';
import { EventForm, type AddEventInput } from '@/directo/event-form';
import { useApp } from '@/auth/context';
import { useSession } from '@/auth/session';
import { useCached } from '@/data/use-cached';
import { useIsOnline } from '@/data/connectivity';
import { invalidateAfterWrite } from '@/data/cache-resources';
import { useEventQueue } from '@/directo/use-event-queue';
import { QuickEntry, type ActorChip } from '@/directo/quick-entry';
import { DirectoFieldCard, type FieldCardPlayer } from '@/directo/field-card';
import { PlayerStatsCard } from '@/directo/player-stats-card';
import { buildPlayerStatsRows } from '@/directo/player-stats';
import { reportDataError } from '@/lib/report-error';
import { uuidv4 } from '@/lib/uuid';
import { OfflineBanner, LoadingScreen, EmptyState, ScreenTitle } from '@/ui/feedback';
import { KeyboardScrollView } from '@/ui/keyboard';
import { useTranslations } from '@/locale/provider';
import { formatShortDateTime } from '@/lib/format-date';
import { whilePending } from '@/lib/while-pending';
import { BRAND } from '@/theme';

/** Eventos que se listan en el timeline (misma familia que B2). */
const LISTED_EVENTS = new Set([
  'goal',
  'penalty',
  'assist',
  'yellow_card',
  'red_card',
  'substitution',
  'corner',
  'foul',
  'offside',
  'shot',
]);

/**
 * O2-9a — CONTROL del directo (staff): el RELOJ y el ESTADO del partido. Lee el estado
 * (core `getMatchDetailFromClient`, read-only, compartido con B2) y ofrece los controles
 * de reloj/estado: iniciar, pausar/reanudar, terminar parte, empezar siguiente periodo,
 * ajuste manual, finalizar y reabrir. El reloj es ESCRITURA RLS DIRECTA y ONLINE (no
 * encolable: son filas autoritativas de match_state/match_periods) → WRITE-GUARD: sin red
 * los controles van deshabilitados con aviso; NADA de cola (la cola es solo eventos, 9b).
 * GATE server-side (`user_can_record_match`): sin permiso, controles deshabilitados; un
 * rechazo llega como forbidden. El reloj TICKEA local (matchPhase, como B2), sin polling
 * del cronómetro. Caché event-scoped (`directo-estado.${eventId}`), lectura offline del
 * último estado. La ENTRADA de eventos y el timeline en vivo son 9b (hueco abajo).
 */

const LIVE_POLL_MS = 15_000;
type ControlData = {
  detail: MatchDetail;
  canRecord: boolean;
  roster: LineupRosterPlayer[];
  /** Lo persistido del ONCE VIVO (huecos, banquillo, cambios, expulsiones,
   *  ausencias, régimen). Se deriva abajo, sumándole la cola. */
  squad: LiveSquadInputs;
  /**
   * Punto 7 — lo que necesita la tabla de minutos: el once CONGELADO al pitido y
   * los eventos propios contables. `null` = la lectura falló (la tabla lo dice en
   * vez de pintar ceros). Opcional porque una caché guardada por una versión
   * anterior de la app no lo trae: también se pinta como «no se pudo cargar»
   * hasta que la relectura llega.
   */
  stats?: PlayerStatsInputs | null;
};

/** "Ahora" que tickea cada segundo con el partido en vivo (patrón B1/B2, sin setState-en-effect del reloj). */
function useTickingNow(active: boolean): number {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** Fallback de "ahora" sin ticking: arranque del periodo en curso (elapsed 0). */
function frozenNow(periods: ClockPeriod[]): number {
  const running = periods.find((p) => p.running && p.lastStartedAt);
  return running?.lastStartedAt ? Date.parse(running.lastStartedAt) : 0;
}

function errorKeyFor(e: ClockWriteError): string {
  switch (e) {
    case 'forbidden':
      return 'directo_control.err_forbidden';
    case 'no_official_lineup':
      return 'directo_control.err_no_lineup';
    case 'regulation_incomplete':
      return 'directo_control.err_regulation';
    case 'already_closed':
      return 'directo_control.err_closed';
    case 'not_live':
      return 'directo_control.err_not_live';
    default:
      return 'directo_control.err_generic';
  }
}

export function DirectoControlScreen({ eventId }: { eventId: string | null }) {
  const t = useTranslations('');
  const { activeClub, theme } = useApp();
  const online = useIsOnline();
  const clubId = activeClub?.club.id ?? null;
  const accent = theme?.color ?? BRAND.navy;

  const { data, fromCache, loading, refresh } = useCached<ControlData | null>(
    eventScopedCacheKey('directo-estado', eventId ?? 'none'),
    async (sb) => {
      if (!eventId || !clubId) return null;
      const detail = await getMatchDetailFromClient(sb, clubId, eventId);
      if (!detail) return null;
      const canRecord = await userCanRecordMatchFromClient(sb, eventId);
      // Roster (nombres/dorsales + banquillo) para la entrada rápida de 9b. Se
      // cachea junto al estado → la entrada de eventos funciona también offline.
      const lineup = await getLineupForEventFromClient(sb, { clubId, eventId });
      // El once vivo va en la MISMA lectura que el estado: se cachea con él, así
      // que el entrenador sin cobertura sigue teniendo las listas de cambio
      // buenas, que es cuando más falta hacen.
      const squad = await getLiveSquadInputsFromClient(sb, eventId);
      // Un fallo de la tabla de minutos no puede tumbar la pantalla del partido
      // (el reloj y la entrada rápida no la necesitan): se queda en null, y se avisa.
      const stats = await getPlayerStatsInputsFromClient(sb, eventId).catch((err: unknown) => {
        reportDataError('read:directo-stats', err);
        return null;
      });
      return { detail, canRecord, roster: lineup?.roster ?? [], squad, stats };
    },
  );

  const { user } = useSession();
  const userId = user?.id ?? null;
  const router = useRouter();

  // Punto 10 — QUÉ botón del reloj está en marcha (null = ninguno): ese enseña el
  // spinner y todos quedan bloqueados hasta que la pantalla ya pinta lo guardado.
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // Hoja de corrección: qué fila se está corrigiendo, y su propio busy/error (los del
  // reloj son otros: un fallo al corregir no debe pintar un error del cronómetro).
  const [editing, setEditing] = useState<DetailEvent | null>(null);
  // El alta se abre DESDE la hoja de corrección y arranca en el minuto de la fila que
  // se estaba mirando: es el minuto que el entrenador tiene en la cabeza.
  const [adding, setAdding] = useState<number | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const detail = data?.detail ?? null;
  const canRecord = !!data?.canRecord;
  const status = detail?.status ?? 'not_started';
  const isLive = status === 'live';
  const now = useTickingNow(isLive);

  // O2-9b — COLA de eventos offline (la única escritura offline). Encola optimista
  // y drena idempotente al haber red; su motor es puro (core).
  const queue = useEventQueue(eventId, online);
  const { reconcile } = queue;

  // Poll en vivo (como B2): refleja cambios de estado/eventos de otro dispositivo o de
  // la web. El cronómetro NO depende del poll (tickea local); esto solo re-lee el estado.
  useEffect(() => {
    if (!isLive) return;
    const id = setInterval(refresh, LIVE_POLL_MS);
    return () => clearInterval(id);
  }, [isLive, refresh]);

  // Al llegar eventos del servidor, PODAR de la cola los `uploaded` ya confirmados
  // (ida y vuelta). La key concatena los ids servidos para disparar solo al cambiar.
  const serverIdsKey = (detail?.events ?? []).map((e) => e.id).join(',');
  useEffect(() => {
    if (!detail) return;
    reconcile(new Set(detail.events.map((e) => e.id)));
    // serverIdsKey resume detail.events; reconcile es estable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverIdsKey, reconcile]);

  // WRITE-GUARD + GATE (cliente): controlar el reloj exige permiso, red y no estar ocupado.
  const editable = canRecord && online && !busy;

  const run = useCallback(
    async (
      key: string,
      fn: (
        sb: typeof supabase,
        input: unknown,
      ) => Promise<{ ok: true } | { ok: false; error: ClockWriteError }>,
      input: unknown,
    ) => {
      if (!eventId || !editable) return;
      setErrorKey(null);
      await whilePending(
        (on) => setPending(on ? key : null),
        async () => {
          const r = await fn(supabase, input);
          if (!r.ok) {
            setErrorKey(errorKeyFor(r.error));
            return;
          }
          void invalidateAfterWrite('matchState');
          await refresh(); // refleja lo GUARDADO antes de soltar el botón
        },
      );
    },
    [eventId, editable, refresh],
  );

  if (!eventId) return <EmptyState message={t('directo_control.pick_match')} />;
  if (loading) return <LoadingScreen />;
  // Se comprueba `data` y no `detail` para que a partir de aquí TypeScript sepa
  // que el resto de la lectura —el roster y el once vivo— también está.
  if (!data || !detail) return <EmptyState message={t('directo_control.unavailable')} />;

  const periods = detail.periods;
  const cur = currentPeriod(periods);
  const running = isClockRunning(periods);
  // Cuántos periodos regulares juega la categoría: de ello dependen el periodo
  // que toca, si esto es descanso y si se puede finalizar ya.
  const cuantos = detail.periodCount;
  const atBreak = isAtBreak(periods, cuantos);
  const next = nextPeriodAfter(periods, cuantos);
  const canFinish = canFinishMatch(periods, cuantos);
  // ¿Ha empezado DE VERDAD? La pregunta es de core (`matchHasStarted`) y la hacen
  // las dos pantallas que controlan un partido, esta y la de la web. Antes aquí se
  // miraba `status === 'not_started'` a secas, y un partido en `live` sin periodos
  // —un arranque que se quedó a medias— dejaba la tarjeta del reloj con su título
  // y NADA debajo: ni empezar, ni pausar, ni finalizar, ni el enlace a la carga del
  // acta (que se esconde en vivo). Sin salida, y en el móvil del entrenador.
  const haEmpezado = matchHasStarted(periods, status);
  const ref = { event_id: eventId };

  // Reloj/fase (matchPhase, tick local en vivo).
  const { phase, minute, addedTime } = matchPhase({
    status: detail.status,
    periods,
    halfDurationMinutes: detail.halfDurationMinutes,
    periodCount: detail.periodCount,
    nowMs: isLive ? now : frozenNow(periods),
  });
  const minuteText =
    isLive && phaseShowsMinute(phase)
      ? addedTime > 0
        ? t('directo.minute_added', { minute: String(minute), added: String(addedTime) })
        : t('directo.minute', { minute: String(minute) })
      : t(`directo.phase.${periodLabelKey(phase, detail.periodCount)}`);

  const periodLabel = (p: PeriodKind) => t(`directo_control.period.${periodLabelKey(p, cuantos)}`);

  // O2-9b — TIMELINE y MARCADOR OPTIMISTAS: eventos del servidor + los de la cola
  // (pending/uploaded, sin failed), deduplicados por uuid (mergeLiveEvents), y el
  // marcador RE-DERIVADO con computeScore (no se sincroniza; se calcula).
  const roster = data?.roster ?? [];
  const nameById = new Map(
    roster.map((r) => [r.playerId, `${r.firstName} ${r.lastName}`.trim()] as const),
  );
  const dorsalById = new Map(roster.map((r) => [r.playerId, r.dorsal] as const));
  const overlayEvents: DetailEvent[] = queue.overlay.map((r) => {
    // El AUTOGOL es del rival en el marcador y nuestro en el acta: lleva el nombre
    // del autor, no un dorsal. Misma regla que el timeline del servidor (core).
    const autogol = isOwnGoal({ side: r.side, type: r.type, playerId: r.player_id });
    // Y el espejo: gol NUESTRO metido por uno del rival (mig 20261134000000), con su
    // dorsal. Misma regla que `detail.ts`, para que la fila no cambie de etiqueta al
    // subir. Lo mismo el rival SIN dorsal (fuera de juego de un toque) y lo nuestro
    // SIN jugador (córner, falta del rival): «—» como el acta, no «Jugador».
    const autogolRival = isRivalOwnGoal({
      side: r.side,
      type: r.type,
      playerId: r.player_id,
      rivalDorsal: r.rival_dorsal,
    });
    return {
      id: r.id,
      side: r.side,
      type: r.type,
      label:
        (r.side === 'rival' && !autogol) || autogolRival
          ? rivalActorLabel(r.rival_dorsal)
          : r.player_id
            ? nameById.get(r.player_id) || t('directo_entry.player')
            : '—',
      ownGoal: autogol || autogolRival,
      // El resultado del penalti viaja con la fila encolada: `computeScore` cuenta
      // un penalti solo si está marcado, y este marcador se re-deriva de estas
      // filas. Sin esto, el gol de penalti no aparecería hasta que subiera.
      outcome: r.metadata.outcome ?? null,
      clockSeconds: r.clock_seconds,
      displayMinute: r.display_minute,
      period: r.period as PeriodKind,
    };
  });
  const mergedEvents = mergeLiveEvents(detail.events, overlayEvents);
  const score = computeScore(mergedEvents);
  const serverIds = new Set(detail.events.map((e) => e.id));
  const optimisticIds = new Set(queue.overlay.map((r) => r.id).filter((id) => !serverIds.has(id)));

  // ── EL ONCE VIVO ──────────────────────────────────────────────────────────
  // Quién está en el campo AHORA y quién puede entrar. Lo resuelve `deriveSquad`
  // (core) desde lo persistido MÁS las sustituciones que siguen en la cola: sin
  // esa segunda mitad, el entrenador tocaría un cambio y las listas no se moverían
  // hasta que la fila subiera al servidor — en la pantalla donde acaba de tocar.
  //
  // Antes de esto, «quién sale» eran los TITULARES de la alineación oficial y
  // «quién entra» el resto de la convocatoria. Tras el primer cambio las dos
  // listas mentían, y un cambio apuntado sobre el jugador equivocado reparte mal
  // los minutos de todo el equipo: `playing-time` los calcula POR estos eventos, y
  // acaban en la ficha de cada crío.
  const subsPendientes: Sub[] = queue.overlay
    .filter((r) => r.type === 'substitution' && r.player_id && r.related_player_id)
    .map((r) => ({ out: r.player_id as string, in: r.related_player_id as string }));
  const squad = deriveLiveSquad(data.squad, subsPendientes);

  const chipDe = (playerId: string): ActorChip => ({
    id: playerId,
    label: nameById.get(playerId) || t('directo_entry.player'),
    dorsal: dorsalById.get(playerId) ?? null,
  });
  const enCampo: ActorChip[] = squad.onField.map((slot) => chipDe(slot.playerId));
  const puedenEntrar: ActorChip[] = squad.eligibleInIds.map(chipDe);

  // El campo pinta el once vivo con su posición ya resuelta por core (incluida la
  // herencia: el que entra ocupa el hueco y la posición del que salió).
  const enCampoConPosicion: FieldCardPlayer[] = squad.onField.map((slot) => ({
    playerId: slot.playerId,
    label: nameById.get(slot.playerId) || t('directo_entry.player'),
    dorsal: dorsalById.get(slot.playerId) ?? null,
    positionCode: slot.positionCode,
    xPct: slot.xPct,
    yPct: slot.yPct,
  }));
  // El banquillo del campo son los que PUEDEN entrar, y no todo el que está fuera:
  // un expulsado, un ausente o quien ya salió sin derecho a reentrada no son
  // opciones, y un banquillo en un directo responde a «a quién puedo meter».
  // ── MINUTOS Y ESTADÍSTICAS (punto 7) ──────────────────────────────────────
  // Lo persistido MÁS la cola, como el once vivo: un cambio tocado sin cobertura
  // mueve los minutos en el acto. El reloj es el mismo que el marcador.
  const statsRows = data.stats
    ? buildPlayerStatsRows({
        onFieldIds: squad.onField.map((slot) => slot.playerId),
        roster: roster.map((r) => ({
          playerId: r.playerId,
          label: nameById.get(r.playerId) || t('directo_entry.player'),
          dorsal: r.dorsal,
        })),
        starterIds: data.stats.starterIds,
        events: playerStatsEventsWithQueue(data.stats.events, queue.overlay),
        matchClockSeconds: clockSecondsAt(periods, isLive ? now : frozenNow(periods)),
        absentIds: data.squad.absent,
      })
    : null;

  const banquillo = puedenEntrar.map((c) => ({
    playerId: c.id,
    label: c.label,
    dorsal: c.dorsal,
  }));

  // ── CORRECCIÓN de un evento ya subido (borrar · minuto · actor) ────────────
  // Escritura RLS DIRECTA y ONLINE, como el reloj: no se encola. La regla de si se
  // puede está en core (`eventEditAvailability`), no aquí.
  const editAvailability = eventEditAvailability({
    canRecord,
    online,
    status: detail.status,
  });

  const correccion = async (fn: () => Promise<EventEditOutcome>) => {
    setEditError(null);
    await whilePending(setEditBusy, async () => {
      const r = await fn();
      if (!r.ok) {
        setEditError(editErrorKeyFor(r.error));
        return;
      }
      // La fila cambió en el servidor: se vuelve a leer en vez de parchear en local (el
      // timeline y el marcador se DERIVAN de los eventos, no se sincronizan). La hoja se
      // cierra cuando la relectura ya llegó: así no se ve un instante la fila vieja.
      await refresh();
      setEditing(null);
      setAdding(null);
    });
  };

  const onDeleteEvent = (rowId: string) =>
    void correccion(() => deleteMatchEventFromClient(supabase, { event_id: eventId, id: rowId }));

  const onEventMinute = (rowId: string, minute: number) =>
    void correccion(() =>
      updateMatchEventMinuteFromClient(supabase, {
        event_id: eventId,
        id: rowId,
        display_minute: minute,
      }),
    );

  const onAddEvent = (input: AddEventInput) =>
    void correccion(() =>
      addMatchEventFromClient(supabase, {
        ...input,
        event_id: eventId,
        id: uuidv4(),
      }),
    );

  const onEventActor = (rowId: string, actor: { playerId?: string; rivalDorsal?: number }) =>
    void correccion(() =>
      updateMatchEventActorFromClient(supabase, {
        event_id: eventId,
        id: rowId,
        player_id: actor.playerId,
        rival_dorsal: actor.rivalDorsal,
      }),
    );

  // Registrar un evento: uuid + reloj CONGELADOS en el toque → fila completa →
  // encolar (optimista + persistente). La subida idempotente la hace el hook.
  const onRegister = (input: QuickEntryInput) => {
    if (!eventId || !clubId || !userId) return;
    const row = buildMatchEventRow(input, {
      id: uuidv4(),
      eventId,
      clubId,
      createdBy: userId,
      periods: detail.periods,
      nowMs: Date.now(),
    });
    void queue.enqueue(row);
  };

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <KeyboardScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
        <ScreenTitle>{t('directo_control.title')}</ScreenTitle>

        {/* Marcador + reloj (derivado; el reloj tickea local). */}
        <View
          className="rounded-2xl border border-zinc-200 p-4"
          style={{ borderLeftWidth: 4, borderLeftColor: accent }}
        >
          <View className="flex-row items-center justify-center gap-2">
            <View
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: detail.teamColor || accent }}
            />
            <Text className="text-xs text-zinc-400" numberOfLines={1}>
              {detail.teamName} · {detail.categoryName}
            </Text>
          </View>
          {/* E4 — Fecha del partido (día + hora): la cabecera del entrenador no la pintaba. */}
          <Text className="mt-0.5 text-center text-xs text-zinc-400">
            {formatShortDateTime(t, detail.startsAt)}
          </Text>
          <View className="mt-1 flex-row items-center justify-center gap-3">
            <Text className="text-base font-bold text-[#0F1B2E]" numberOfLines={1}>
              {detail.teamName}
            </Text>
            <Text className="text-3xl font-extrabold text-[#0F1B2E] tabular-nums">
              {score.own} - {score.rival}
            </Text>
            <Text className="text-base font-bold text-[#0F1B2E]" numberOfLines={1}>
              {detail.opponentName ?? ''}
            </Text>
          </View>
          <View className="mt-2 flex-row items-center justify-center gap-2">
            {isLive ? (
              <View
                className={`rounded-full px-2 py-0.5 ${running ? 'bg-red-500' : 'bg-amber-500'}`}
              >
                <Text className="text-[10px] font-bold text-white">
                  {running ? t('directo.live') : t('directo_control.paused')}
                </Text>
              </View>
            ) : null}
            <Text className="text-base text-zinc-600 tabular-nums">{minuteText}</Text>
          </View>
        </View>

        {/* Aviso de gate / write-guard. */}
        {!canRecord ? (
          <Banner text={t('directo_control.no_permission')} />
        ) : !online ? (
          <Banner text={t('directo_control.offline_write')} />
        ) : null}
        {errorKey ? (
          <View className="rounded-xl bg-red-50 px-4 py-2">
            <Text className="text-center text-xs text-red-600">{t(errorKey)}</Text>
          </View>
        ) : null}

        {/* CONTROLES de reloj/estado según la fase. */}
        <View className="rounded-2xl border border-zinc-200 p-4" style={{ gap: 10 }}>
          <Text className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
            {t('directo_control.clock')}
          </Text>

          {/* ARRANCAR. `status !== 'closed'` va delante porque un partido cerrado no
              se arranca, se REABRE (su botón está más abajo); y el mismo pulsador
              repara el atasco, porque `startMatchFromClient` es idempotente: con el
              estado ya en `live` congela el once que falte y crea la 1ª parte. */}
          {status !== 'closed' && !haEmpezado ? (
            <Btn
              label={t('directo_control.start_match')}
              accent={accent}
              disabled={!editable}
              pending={pending === 'start'}
              onPress={() => run('start', startMatchFromClient, ref)}
              primary
            />
          ) : null}

          {status === 'live' ? (
            <>
              {atBreak && next ? (
                <Btn
                  label={t('directo_control.start_next', { period: periodLabel(next.period) })}
                  accent={accent}
                  disabled={!editable}
                  pending={pending === 'next'}
                  onPress={() =>
                    run('next', startNextPeriodFromClient, {
                      event_id: eventId,
                      period: next.period,
                    })
                  }
                  primary
                />
              ) : running ? (
                <Btn
                  label={t('directo_control.pause')}
                  accent={accent}
                  disabled={!editable}
                  pending={pending === 'pause'}
                  onPress={() => run('pause', pauseClockFromClient, ref)}
                />
              ) : cur && !cur.ended ? (
                <Btn
                  label={t('directo_control.resume')}
                  accent={accent}
                  disabled={!editable}
                  pending={pending === 'resume'}
                  onPress={() => run('resume', resumeClockFromClient, ref)}
                  primary
                />
              ) : null}

              {cur && !cur.ended ? (
                <>
                  <Btn
                    label={t('directo_control.end_period')}
                    accent={accent}
                    disabled={!editable}
                    pending={pending === 'end'}
                    onPress={() => run('end', endPeriodFromClient, ref)}
                  />
                  <View className="flex-row items-center justify-center gap-2">
                    <Text className="text-xs text-zinc-400">{t('directo_control.adjust')}</Text>
                    {[-60, -10, 10, 60].map((d) => (
                      <Pressable
                        key={d}
                        disabled={!editable}
                        onPress={() =>
                          run('adjust', adjustClockFromClient, {
                            event_id: eventId,
                            delta_seconds: d,
                          })
                        }
                        className="rounded-lg border border-zinc-200 px-2.5 py-1.5 active:opacity-70"
                        style={{ opacity: editable ? 1 : 0.4 }}
                      >
                        <Text className="text-xs text-zinc-600 tabular-nums">
                          {d > 0 ? `+${d}` : `${d}`}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}

              {canFinish ? (
                <Btn
                  label={t('directo_control.finish')}
                  accent={accent}
                  disabled={!editable}
                  pending={pending === 'finish'}
                  onPress={() => run('finish', finishMatchFromClient, ref)}
                  danger
                />
              ) : null}
            </>
          ) : null}

          {/* CARGA MANUAL del acta. Se ofrece cuando el partido NO está en juego: o no
              se abrió nunca (el caso real — el entrenador estaba solo y no pudo
              apuntar nada) o ya terminó y falta meter lo de la libreta. En vivo no
              aparece: ahí lo que toca es la entrada rápida de arriba. */}
          {status !== 'live' ? (
            <Btn
              label={t('partido_directo.quick.link')}
              accent={accent}
              disabled={false}
              onPress={() => router.push({ pathname: '/staff/carga-acta', params: { eventId } })}
            />
          ) : null}

          {status === 'closed' ? (
            <>
              {/* O2-9c — al pitar el final se llega al post-partido (valoraciones). */}
              <Btn
                label={t('directo_control.go_post_match')}
                accent={accent}
                disabled={false}
                onPress={() =>
                  router.push({ pathname: '/staff/post-partido', params: { eventId } })
                }
                primary
              />
              <ConfirmBtn
                label={t('directo_control.reopen')}
                confirmLabel={t('directo_control.reopen_confirm')}
                disabled={!editable}
                pending={pending === 'reopen'}
                onConfirm={() => run('reopen', reopenMatchFromClient, ref)}
              />
            </>
          ) : null}
        </View>

        {/* EL CAMPO. El entrenador ve quién está dentro antes de tocar nada — y lo
            ve con los cambios ya aplicados, que es lo que esta pieza vino a
            arreglar. Mismo bloque que pinta la pantalla de familia. */}
        {haEmpezado ? (
          <DirectoFieldCard
            title={t('directos.field_title')}
            formationCode={detail.formationCode}
            field={enCampoConPosicion}
            bench={banquillo}
            accent={accent}
          />
        ) : null}

        {/* O2-9b — ENTRADA RÁPIDA de eventos (solo con el partido EN JUEGO). Registra
            optimista + persistente; offline queda en la cola y sube al reconectar.
            Pide `haEmpezado` además de `isLive`, y no por simetría: sin periodos,
            `playerEventClockFields` devuelve 0 segundos y cae de vuelta en
            'first_half', así que un gol apuntado en un partido atascado se habría
            guardado en el minuto 0 de una parte que no existe. No falla: MIENTE. */}
        {isLive && haEmpezado && canRecord ? (
          <QuickEntry
            enCampo={enCampo}
            puedenEntrar={puedenEntrar}
            accent={accent}
            disabled={false}
            onRegister={onRegister}
            // SEGUNDO PISO: el formulario de los diez tipos, arrancando en el
            // minuto que marca el reloj ahora mismo — que es el minuto que el
            // entrenador tiene en la cabeza cuando lo abre.
            onMore={() => {
              setEditError(null);
              setAdding(minute);
            }}
          />
        ) : null}

        {/* Estado de la cola: pendientes de subir + rechazados (aviso, no se pierden). */}
        {queue.pendingCount > 0 ? (
          <View className="flex-row items-center justify-center gap-2 rounded-xl bg-amber-50 px-4 py-2">
            <View className="h-2 w-2 rounded-full bg-amber-500" />
            <Text className="text-xs text-amber-700">
              {t('directo_entry.pending', { count: String(queue.pendingCount) })}
            </Text>
          </View>
        ) : null}
        {queue.failedCount > 0 ? (
          <FailedBanner
            count={queue.failedCount}
            onRetry={queue.retryFailed}
            onDiscard={queue.discardFailed}
          />
        ) : null}

        {/* TIMELINE en vivo: servidor + cola, deduplicado por uuid. Tocar una fila YA
            SUBIDA abre la hoja de corrección; las de la cola no son pulsables. */}
        <EventsTimeline
          events={mergedEvents}
          optimisticIds={optimisticIds}
          onPick={(e) => {
            setEditError(null);
            setEditing(e);
          }}
        />

        {/* Punto 7 — minutos y estadísticas de cada jugador, en vivo. */}
        {haEmpezado ? <PlayerStatsCard rows={statsRows} /> : null}

        {adding != null ? (
          <View className="rounded-2xl border border-zinc-200 p-4" style={{ gap: 12 }}>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                {t('partido_directo.timeline.add')}
              </Text>
              <Pressable
                onPress={() => {
                  setAdding(null);
                  setEditError(null);
                }}
                className="px-2 py-1 active:opacity-60"
              >
                <Text className="text-xs text-zinc-500">
                  {t('partido_directo.timeline.add_cancel')}
                </Text>
              </Pressable>
            </View>
            {editAvailability === 'edit' ? null : (
              <Banner
                text={t(
                  editAvailability === 'no_permission'
                    ? 'directo_control.no_permission'
                    : editAvailability === 'not_editable'
                      ? 'directo_edit.not_editable'
                      : 'directo_edit.offline',
                )}
              />
            )}
            {editError ? (
              <View className="rounded-xl bg-red-50 px-4 py-2">
                <Text className="text-center text-xs text-red-600">{t(editError)}</Text>
              </View>
            ) : null}
            <EventForm
              roster={roster}
              minutoInicial={adding}
              accent={accent}
              disabled={editAvailability !== 'edit' || editBusy}
              onSubmit={onAddEvent}
            />
          </View>
        ) : null}

        {editing ? (
          <EventEditSheet
            evento={{
              id: editing.id,
              type: editing.type,
              side: editing.side,
              displayMinute: editing.displayMinute ?? Math.floor(editing.clockSeconds / 60),
            }}
            roster={roster}
            availability={editAvailability}
            accent={accent}
            busy={editBusy}
            errorKey={editError}
            onDelete={() => onDeleteEvent(editing.id)}
            onMinute={(minute) => onEventMinute(editing.id, minute)}
            onActor={(actor) => onEventActor(editing.id, actor)}
            onAdd={() => {
              setAdding(editing.displayMinute ?? Math.floor(editing.clockSeconds / 60));
              setEditing(null);
            }}
            onClose={() => {
              setEditing(null);
              setEditError(null);
            }}
          />
        ) : null}
      </KeyboardScrollView>
    </View>
  );
}

/** Aviso de eventos RECHAZADOS por el servidor al subir (RLS/CHECK): no se pierden. */
/**
 * Aviso de filas RECHAZADAS, con sus dos salidas. Antes solo tenia una, reintentar, y
 * para un rechazo PERMANENTE (RLS, CHECK, un jugador que no estaba en el equipo ese
 * dia) reintentar no la arregla: la fila se quedaba en la cola para siempre, con este
 * aviso en pantalla y sin forma de quitarla.
 *
 * `onDiscard` se las lleva TODAS las rechazadas: el aviso cuenta, no enumera, asi que
 * un descarte por fila necesitaria una pantalla que hoy no existe. `dropFailedEntry`
 * (core) toca una sola, y solo si esta `failed`.
 */
function FailedBanner({
  count,
  onRetry,
  onDiscard,
}: {
  count: number;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  const t = useTranslations('');
  return (
    <View className="flex-row items-center justify-between rounded-xl bg-red-50 px-4 py-2">
      <Text className="flex-1 text-xs text-red-600">
        {t('directo_entry.failed', { count: String(count) })}
      </Text>
      <View className="flex-row items-center gap-2">
        <Pressable onPress={onDiscard} className="px-2 py-1.5 active:opacity-60">
          <Text className="text-xs font-semibold text-red-600">{t('directo_entry.discard')}</Text>
        </Pressable>
        <Pressable
          onPress={onRetry}
          className="rounded-lg bg-red-600 px-3 py-1.5 active:opacity-70"
        >
          <Text className="text-xs font-semibold text-white">{t('directo_entry.retry')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Línea de tiempo (misma familia que B2): eventos en orden; marca los sin subir. */
function EventsTimeline({
  events,
  optimisticIds,
  onPick,
}: {
  events: DetailEvent[];
  optimisticIds: Set<string>;
  /**
   * Abrir la hoja de corrección de una fila. Solo llega para las que YA ESTÁN en el
   * servidor: una fila `pending` no se puede corregir porque todavía no existe allí,
   * y una `failed` no se corrige, se descarta.
   */
  onPick: (e: DetailEvent) => void;
}) {
  const t = useTranslations('');
  const listed = events
    .filter((e) => LISTED_EVENTS.has(e.type))
    .sort((a, b) => a.clockSeconds - b.clockSeconds);
  return (
    <View className="rounded-2xl border border-zinc-200 p-4">
      <Text className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-400">
        {t('directo.events')}
      </Text>
      {listed.length === 0 ? (
        <Text className="py-4 text-center text-sm text-zinc-400">{t('directo.no_events')}</Text>
      ) : (
        listed.map((e) => {
          const min = e.displayMinute ?? Math.floor(e.clockSeconds / 60);
          const pending = optimisticIds.has(e.id);
          return (
            <Pressable
              key={e.id}
              disabled={pending}
              onPress={() => onPick(e)}
              className="flex-row items-center gap-3 border-b border-zinc-100 py-2 active:opacity-60"
            >
              <Text className="w-8 text-right text-sm text-zinc-400 tabular-nums">{`${min}'`}</Text>
              <Text className="text-sm font-medium text-[#0F1B2E]">
                {t(`directo.event.${e.type}`)}
              </Text>
              <Text className="flex-1 text-sm text-zinc-500" numberOfLines={1}>
                {/* El AUTOGOL se rotula con el NOMBRE de quien lo marcó, no con
                    «Rival #dorsal»: es del rival en el marcador y nuestro en el acta. */}
                {e.ownGoal
                  ? `${t('partido_directo.own_goal')} · ${e.label}`
                  : e.side === 'rival'
                    ? `${t('directo.event.rival')} ${e.label}`
                    : e.label}
              </Text>
              {pending ? (
                <View className="rounded-full bg-amber-100 px-2 py-0.5">
                  <Text className="text-[10px] font-semibold text-amber-700">
                    {t('directo_entry.unsynced')}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })
      )}
    </View>
  );
}

function Banner({ text }: { text: string }) {
  return (
    <View className="rounded-xl bg-zinc-100 px-4 py-2">
      <Text className="text-center text-xs text-zinc-500">{text}</Text>
    </View>
  );
}

function Btn({
  label,
  accent,
  disabled,
  onPress,
  primary,
  danger,
  pending = false,
}: {
  label: string;
  accent: string;
  disabled: boolean;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
  /** Punto 10: este es el botón pulsado y aún no se ve su resultado. */
  pending?: boolean;
}) {
  const bg = danger ? '#dc2626' : primary ? accent : undefined;
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      className="flex-row items-center justify-center gap-2 rounded-xl px-4 py-3 active:opacity-70"
      style={{
        backgroundColor: bg,
        borderWidth: bg ? 0 : 1,
        borderColor: '#e4e4e7',
        // El pulsado no se apaga: es el que enseña el spinner.
        opacity: disabled && !pending ? 0.4 : 1,
      }}
    >
      {pending ? <ActivityIndicator size="small" color={bg ? '#ffffff' : '#0F1B2E'} /> : null}
      <Text className={`text-center text-sm font-semibold ${bg ? 'text-white' : 'text-[#0F1B2E]'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Botón destructivo en dos pasos (finalizar/reabrir), como la web. */
function ConfirmBtn({
  label,
  confirmLabel,
  disabled,
  onConfirm,
  pending = false,
}: {
  label: string;
  confirmLabel: string;
  disabled: boolean;
  onConfirm: () => void;
  pending?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        if (armed) {
          onConfirm();
          setArmed(false);
        } else {
          setArmed(true);
        }
      }}
      className="flex-row items-center justify-center gap-2 rounded-xl px-4 py-3 active:opacity-70"
      style={{
        borderWidth: 1,
        borderColor: armed ? '#dc2626' : '#e4e4e7',
        backgroundColor: armed ? 'rgba(220,38,38,0.08)' : undefined,
        opacity: disabled && !pending ? 0.4 : 1,
      }}
    >
      {pending ? <ActivityIndicator size="small" color="#0F1B2E" /> : null}
      <Text
        className={`text-center text-sm font-semibold ${armed ? 'text-red-600' : 'text-[#0F1B2E]'}`}
      >
        {armed ? confirmLabel : label}
      </Text>
    </Pressable>
  );
}
