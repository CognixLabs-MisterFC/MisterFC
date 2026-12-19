import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import {
  applyDrop,
  coachFormationToFormation,
  createLineupFromClient,
  eventScopedCacheKey,
  exceedsStarters,
  formatPlayerNameNatural,
  formationsForFormat,
  getFormation,
  getLineupForEventFromClient,
  lineupEmptyAction,
  setLineupFormationFromClient,
  setLineupOfficialFromClient,
  setLineupVisibilityFromClient,
  upsertCallupDecisionFromClient,
  upsertLineupPositionFromClient,
  type DropTarget,
  type Formation,
  type LineupView,
  type PositionAssignment,
} from '@misterfc/core';
import { supabase } from '@/lib/supabase';
import { whilePending } from '@/lib/while-pending';
import { useApp } from '@/auth/context';
import { useCached } from '@/data/use-cached';
import { useIsOnline } from '@/data/connectivity';
import { invalidateAfterWrite } from '@/data/cache-resources';
import { OfflineBanner, LoadingScreen, EmptyState, ScreenTitle } from '@/ui/feedback';
import { LineupBoard, type DropTargetLite } from '@/ui/lineup-field';
import { actionFor, resolveTap, type BoardAction, type TapTarget } from '@/lineup/editor-acciones';
import { MatchPickerScreen } from '@/screens/staff/match-picker';
import { useTranslations } from '@/locale/provider';
import { formatShortDateTime } from '@/lib/format-date';
import { BRAND } from '@/theme';

/**
 * O2-8b — Alineación del partido (staff) con DRAG. Lee la alineación (core
 * `getLineupForEventFromClient`, read-only) y permite editarla arrastrando: colocar en
 * un slot / swap / mandar al banquillo. El estado es OPTIMISTA con `applyDrop` (core) y
 * se REVIERTE si el guardado falla; cada drop persiste incremental con
 * `upsertLineupPositionFromClient` (write RLS directa, sin route handler — editar no
 * dispara fan-out). WRITE-GUARD: sin red o sin permiso, el drag va deshabilitado (no se
 * arrastra y se avisa) — nunca se deja mover algo que no se guarda. GATE server-side
 * (`canManage`/RLS): un rechazo llega como `forbidden` y se maneja con gracia. Caché
 * event-scoped (`alineacion.${eventId}`), lectura offline como el resto.
 */

/** Motivos de descarte: los mismos de la web (`alineacion.out_reason.*`). */
const DISCARD_REASONS = ['tecnico', 'fisico', 'disciplinario', 'personal'] as const;
type DiscardReason = (typeof DISCARD_REASONS)[number];

const ROLE_TO_SHORT: Record<string, string> = {
  GK: 'goalkeeper',
  DF: 'defender',
  MF: 'midfielder',
  FW: 'forward',
};

export function AlineacionScreen({ eventId }: { eventId: string | null }) {
  const t = useTranslations('');
  const { activeClub, theme } = useApp();
  const online = useIsOnline();
  const clubId = activeClub?.club.id ?? null;
  const accent = theme?.color ?? BRAND.navy;

  const { data, fromCache, loading, refresh } = useCached<LineupView | null>(
    eventScopedCacheKey('alineacion', eventId ?? 'none'),
    async (sb) => {
      if (!eventId || !clubId) return null;
      return getLineupForEventFromClient(sb, { clubId, eventId });
    },
  );

  // Estado local editable (semilla desde lo GUARDADO; se resiembra en cada fetch).
  const [positions, setPositions] = useState<PositionAssignment[]>([]);
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set());
  const [hover, setHover] = useState<{
    code: string | null;
    bench: boolean;
    discarded?: boolean;
  }>({ code: null, bench: false });
  // Punto 3: jugador seleccionado por toque. Punto 4: descarte pendiente de motivo.
  const [selected, setSelected] = useState<string | null>(null);
  const [pendingDiscard, setPendingDiscard] = useState<string | null>(null);
  const [discardReason, setDiscardReason] = useState<DiscardReason>('tecnico');
  const [busyFormation, setBusyFormation] = useState(false);
  const [busyShare, setBusyShare] = useState(false);
  const [busyCreate, setBusyCreate] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // Semilla de estado desde lo GUARDADO: se REsemilla en cada fetch nuevo (identidad
  // de `data` cambia) — patrón "ajustar estado al cambiar una prop" de React, sin
  // setState-en-efecto (regla del React Compiler). Durante el drag no hay fetch, así
  // que el estado optimista se conserva; tras refrescar (cambio de formación) se
  // resemilla a lo guardado.
  const [seeded, setSeeded] = useState<LineupView | null>(null);
  if (data !== seeded) {
    setSeeded(data);
    setPositions(data?.positions ?? []);
    setErrorKey(null);
    setSelected(null);
    setPendingDiscard(null);
  }

  const lineupId = data?.lineupId ?? null;
  const format = data?.event.format ?? null;
  const canManage = !!data?.canManage;
  // WRITE-GUARD + GATE (cliente): editar exige permiso, red y una alineación existente.
  const editable = canManage && online && lineupId != null && !busyFormation;

  const formation: Formation | undefined = data?.formationCode
    ? (getFormation(data.formationCode) ??
      (data.coachFormation ? coachFormationToFormation(data.coachFormation) : undefined))
    : undefined;

  // Persiste los jugadores CAMBIADOS por un drop (orden = desplazado→banquillo primero,
  // luego el nuevo titular; core lo devuelve así para no chocar con el tope). Réplica
  // del `persist` de la web: revierte al estado previo ante cualquier error.
  const persist = useCallback(
    async (next: PositionAssignment[], changed: string[], prev: PositionAssignment[]) => {
      if (!lineupId) return;
      setErrorKey(null);
      setSavingIds(new Set(changed));
      for (const pid of changed) {
        const a = next.find((x) => x.playerId === pid);
        if (!a) continue;
        const r = await upsertLineupPositionFromClient(supabase, {
          lineup_id: lineupId,
          player_id: pid,
          location: a.location,
          position_code: a.positionCode,
          x_pct: a.xPct,
          y_pct: a.yPct,
        });
        if (!r.ok) {
          setPositions(prev); // revierte: la UI no muestra un movimiento no guardado
          setSavingIds(new Set());
          setErrorKey(
            r.error === 'too_many_starters'
              ? 'alineacion.field_full'
              : r.error === 'forbidden'
                ? 'alineacion.errors.forbidden'
                : 'alineacion.errors.generic',
          );
          return;
        }
      }
      setSavingIds(new Set());
      // La alineación guardada se ve en el campo del directo (familia/seguidor).
      void invalidateAfterWrite('setLineup');
    },
    [lineupId],
  );

  const onMove = useCallback(
    (playerId: string, target: { kind: 'field'; slotCode: string } | { kind: 'bench' }) => {
      if (!editable) return;
      const prev = positions;
      const { next, changed } = applyDrop(prev, { playerId, target: target as DropTarget }, formation);
      if (changed.length === 0) return;
      // Pre-chequeo del tope (como la web): no dejamos un optimista que el server
      // rechazaría por exceso de titulares.
      if (
        target.kind === 'field' &&
        format &&
        exceedsStarters(next.filter((p) => p.location === 'field').length, format)
      ) {
        setErrorKey('alineacion.field_full');
        return;
      }
      setPositions(next);
      void persist(next, changed, prev);
    },
    [editable, positions, formation, format, persist],
  );

  // Punto 4 — descartar / reincluir desde la alineación: la decisión de convocatoria
  // (core la propaga a todas las alineaciones del partido), y se relee lo guardado.
  const writeDecision = useCallback(
    async (playerId: string, decision: 'called_up' | 'discarded', reason: string | null) => {
      if (!editable || !eventId) return;
      setErrorKey(null);
      await whilePending(
        (on) => setSavingIds(on ? new Set([playerId]) : new Set()),
        async () => {
          const r = await upsertCallupDecisionFromClient(supabase, {
            event_id: eventId,
            player_id: playerId,
            decision,
            reason,
          });
          if (!r.ok) {
            setErrorKey(
              r.error === 'forbidden' ? 'alineacion.errors.forbidden' : 'alineacion.errors.generic',
            );
            return;
          }
          void invalidateAfterWrite('upsertCallupDecision');
          void invalidateAfterWrite('setLineup');
          await refresh();
        },
      );
    },
    [editable, eventId, refresh],
  );

  const discardedIds = new Set((data?.discarded ?? []).map((d) => d.playerId));
  const actionCtx = {
    isDiscarded: (pid: string) => discardedIds.has(pid),
    writesCallup: data?.writesCallup ?? false,
  };

  const run = (action: BoardAction | null) => {
    if (!action) return;
    if (action.kind === 'move') onMove(action.playerId, action.target);
    else if (action.kind === 'discard') {
      setDiscardReason('tecnico');
      setPendingDiscard(action.playerId);
    } else void writeDecision(action.playerId, 'called_up', null);
  };

  const onDrop = (playerId: string, target: DropTargetLite) => {
    if (!editable) return;
    setSelected(null);
    run(actionFor(playerId, target, actionCtx));
  };

  const onTap = (tap: TapTarget) => {
    if (!editable) return;
    const r = resolveTap(selected, tap, actionCtx);
    setSelected(r.selected);
    run(r.action);
  };

  // Cambiar formación (escritura, write-guard): réplica de la web (Fix #8) — fija la
  // formación y VACÍA el campo (todos al banquillo) para que el coach coloque a mano.
  const onChangeFormation = useCallback(
    async (code: string) => {
      if (!editable || !lineupId || busyFormation) return;
      if (code === data?.formationCode) return;
      setErrorKey(null);
      await whilePending(setBusyFormation, async () => {
        const rf = await setLineupFormationFromClient(supabase, {
          lineup_id: lineupId,
          formation_code: code,
        });
        if (!rf.ok) {
          setErrorKey(
            rf.error === 'forbidden' ? 'alineacion.errors.forbidden' : 'alineacion.errors.generic',
          );
          return;
        }
        // Vacía el campo: cada titular actual → banquillo (net = campo vacío + code nuevo).
        for (const p of positions.filter((x) => x.location === 'field')) {
          const r = await upsertLineupPositionFromClient(supabase, {
            lineup_id: lineupId,
            player_id: p.playerId,
            location: 'bench',
          });
          if (!r.ok) {
            setErrorKey(
              r.error === 'forbidden' ? 'alineacion.errors.forbidden' : 'alineacion.errors.generic',
            );
            await refresh();
            return;
          }
        }
        void invalidateAfterWrite('setLineup');
        await refresh(); // refleja lo GUARDADO
      });
    },
    [editable, lineupId, busyFormation, data, positions, refresh],
  );

  // Compartir con los jugadores = DOS interruptores independientes (igual que la web):
  // "Oficial" (is_official) y "Compartir con equipo" (visibility='team'). El jugador/
  // familia solo la ve si AMBOS están activos (RLS). Marcar oficial exige convocatoria
  // publicada (guardia en core → 'callup_not_published'). Escritura RLS directa; tras
  // el éxito se invalida la caché de la vista del jugador ('shareLineup').
  const shareEditable = canManage && online && lineupId != null && !busyShare;

  const onToggleOfficial = useCallback(
    async (next: boolean) => {
      if (!lineupId || busyShare) return;
      setErrorKey(null);
      await whilePending(setBusyShare, async () => {
        const r = await setLineupOfficialFromClient(supabase, {
          lineup_id: lineupId,
          is_official: next,
        });
        if (!r.ok) {
          setErrorKey(
            r.error === 'callup_not_published'
              ? 'alineacion.official_needs_published'
              : r.error === 'forbidden'
                ? 'alineacion.errors.forbidden'
                : 'alineacion.errors.generic',
          );
          return;
        }
        void invalidateAfterWrite('shareLineup');
        await refresh();
      });
    },
    [lineupId, busyShare, refresh],
  );

  const onToggleShare = useCallback(
    async (next: boolean) => {
      if (!lineupId || busyShare) return;
      setErrorKey(null);
      await whilePending(setBusyShare, async () => {
        const r = await setLineupVisibilityFromClient(supabase, {
          lineup_id: lineupId,
          visibility: next ? 'team' : 'staff',
        });
        if (!r.ok) {
          setErrorKey(
            r.error === 'forbidden' ? 'alineacion.errors.forbidden' : 'alineacion.errors.generic',
          );
          return;
        }
        void invalidateAfterWrite('shareLineup');
        await refresh();
      });
    },
    [lineupId, busyShare, refresh],
  );

  // CREAR la alineación: la pantalla ya no es un callejón sin salida cuando el
  // partido no tiene ninguna. Delega en core (`createLineupFromClient`), que crea la
  // cabecera («Plan A» + primera formación de la modalidad) y siembra el banquillo
  // con los convocados — la misma regla que usa la web.
  //
  // POR QUÉ UN BOTÓN Y NO AL ABRIR, como hace la web: aquí la lectura va por la capa
  // de caché y se REPITE al enfocar la pantalla, así que auto-crear sería escribir
  // desde un camino de lectura (y crear alineaciones por pasearse por la app). El
  // botón cuesta un toque y deja la lectura limpia.
  //
  // WRITE-GUARD de la casa: sin red no se pulsa (crear no se encola; la cola offline
  // es solo del directo) y sin permiso no hay botón, sino la frase que lo dice.
  const onCreate = useCallback(async () => {
    if (!eventId || !canManage || !online || busyCreate) return;
    setErrorKey(null);
    await whilePending(setBusyCreate, async () => {
      const r = await createLineupFromClient(supabase, { event_id: eventId });
      if (!r.ok) {
        // Cadena por error, con `generic` de red de seguridad: el bloque
        // `alineacion.errors.*` cubre hoy los once valores de `LineupWriteError`, y si
        // core añade uno nuevo sale una frase y no la clave en crudo.
        setErrorKey(
          r.error === 'forbidden'
            ? 'alineacion.errors.forbidden'
            : r.error === 'event_without_team'
              ? 'alineacion.errors.event_without_team'
              : r.error === 'not_found'
                ? 'alineacion.errors.not_found'
                : 'alineacion.errors.generic',
        );
        return;
      }
      // La cabecera YA está escrita (no hay transacción sobre PostgREST). Si falló la
      // siembra, el banquillo queda vacío y desde aquí no hay forma de rellenarlo: se
      // pinta solo desde `lineup_positions`, así que no hay ficha que arrastrar y
      // volver a pulsar crearía una SEGUNDA alineación. Se dice tal cual.
      if (r.seedError) setErrorKey('alineacion.create_seed_failed');
      void invalidateAfterWrite('setLineup');
      await refresh();
    });
  }, [eventId, canManage, online, busyCreate, refresh]);

  // E6 — Sin eventId (abierta desde el menú): en vez de un texto sin salida, se
  // interpone el SELECTOR de partido (partidos de la temporada, pasados y futuros).
  if (!eventId) return <MatchPickerScreen target="alineacion" />;
  if (loading) return <LoadingScreen />;
  if (!data) return <EmptyState message={t('alineacion.unavailable')} />;

  // Qué ofrecer si el partido NO tiene alineación: crear, crear-sin-red o decir que
  // no tienes permiso. La decisión es una regla pura de core (medida con tests; la
  // app nativa no tiene tests de componente).
  const sinAlineacion = lineupEmptyAction({ canManage, online });

  const rosterById = new Map(data.roster.map((r) => [r.playerId, r]));
  const labelOf = (pid: string): string => {
    const r = rosterById.get(pid);
    return r
      ? formatPlayerNameNatural(r.firstName, r.lastName) || pid.slice(0, 4)
      : pid.slice(0, 4);
  };
  const dorsalOf = (pid: string): number | null => rosterById.get(pid)?.dorsal ?? null;
  const slotLabelOf = (_code: string, role: string): string =>
    t(`alineacion.pos_short.${ROLE_TO_SHORT[role] ?? 'midfielder'}`);
  // Motivo de descarte: el de la lista, traducido; otro texto libre, tal cual.
  const reasonLabel = (reason: string | null): string | null =>
    reason == null
      ? null
      : (DISCARD_REASONS as readonly string[]).includes(reason)
        ? t(`alineacion.out_reason.${reason}`)
        : reason;

  const formationLabel =
    (data.formationCode && getFormation(data.formationCode)?.label) ??
    data.coachFormation?.name ??
    data.formationCode ??
    '—';

  const catalog = format ? formationsForFormat(format) : [];
  const e = data.event;

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
        <ScreenTitle>{t('alineacion.title')}</ScreenTitle>

        {/* Cabecera del partido + formación. */}
        <View className="rounded-2xl border border-zinc-200 p-4">
          <View className="flex-row items-center gap-2">
            <View className="h-4 w-4 rounded-full" style={{ backgroundColor: e.teamColor }} />
            <Text className="flex-1 text-base font-bold text-[#0F1B2E]" numberOfLines={1}>
              {e.title}
              {e.opponentName ? ` · ${e.opponentName}` : ''}
            </Text>
          </View>
          <Text className="mt-1 text-xs text-zinc-400" numberOfLines={1}>
            {[formatShortDateTime(t, e.startsAt), e.teamName, e.categoryName]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <View className="mt-2 flex-row items-center gap-2">
            <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: accent }}>
              <Text className="text-[11px] font-semibold text-white">{formationLabel}</Text>
            </View>
            {data.lineupName ? (
              <Text className="text-xs text-zinc-500" numberOfLines={1}>
                {data.lineupName}
                {data.isOfficial ? ` · ${t('alineacion.official')}` : ''}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Aviso de gate/write-guard. */}
        {lineupId != null && !canManage ? (
          <Banner text={t('alineacion.no_permission')} />
        ) : lineupId != null && !online ? (
          <Banner text={t('alineacion.offline_write')} />
        ) : null}
        {errorKey ? (
          <View className="rounded-xl bg-red-50 px-4 py-2">
            <Text className="text-center text-xs text-red-600">{t(errorKey)}</Text>
          </View>
        ) : null}

        {data.lineupId == null ? (
          <View className="rounded-2xl border border-zinc-200 p-4" style={{ gap: 10 }}>
            <Text className="text-sm text-zinc-500">{t('alineacion.none_yet')}</Text>
            {sinAlineacion === 'no_permission' ? (
              // Lo que pedía el censo: sin permiso la pantalla lo DICE, en vez de
              // dejar la misma frase que a quien sí puede crearla.
              <Text className="text-xs text-zinc-400">
                {t('alineacion.create_no_permission')}
              </Text>
            ) : (
              <>
                <Text className="text-xs text-zinc-400">{t('alineacion.create_hint')}</Text>
                <Pressable
                  disabled={sinAlineacion === 'create_offline' || busyCreate}
                  onPress={onCreate}
                  className="self-start rounded-full px-4 py-2 active:opacity-70"
                  style={{
                    backgroundColor: accent,
                    opacity: sinAlineacion === 'create_offline' || busyCreate ? 0.4 : 1,
                  }}
                >
                  <Text className="text-sm font-semibold text-white">
                    {t('alineacion.create_cta')}
                  </Text>
                </Pressable>
                {sinAlineacion === 'create_offline' ? (
                  <Banner text={t('alineacion.offline_write')} />
                ) : null}
              </>
            )}
          </View>
        ) : (
          <>
            {/* Selector de formación (escritura; deshabilitado sin permiso/red). */}
            {catalog.length > 0 ? (
              <View>
                <Text className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  {t('alineacion.formation')}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingRight: 8 }}
                >
                  {catalog.map((f) => {
                    const on = f.code === data.formationCode;
                    return (
                      <Pressable
                        key={f.code}
                        disabled={!editable || on}
                        onPress={() => onChangeFormation(f.code)}
                        className="rounded-full px-3 py-1.5 active:opacity-70"
                        style={{
                          backgroundColor: on ? accent : undefined,
                          borderWidth: on ? 0 : 1,
                          borderColor: '#e4e4e7',
                          opacity: !editable && !on ? 0.5 : 1,
                        }}
                      >
                        <Text
                          className={
                            on ? 'text-xs font-semibold text-white' : 'text-xs text-zinc-600'
                          }
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* Compartir con los jugadores: DOS interruptores (Oficial + Compartir
                con equipo), réplica de la web. Solo si AMBOS → jugador/familia la ve. */}
            <View className="gap-3 rounded-2xl border border-zinc-200 p-4">
              <Text className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                {t('alineacion.official_lineup_title')}
              </Text>
              <ToggleRow
                label={t('alineacion.official_label')}
                hint={t('alineacion.official_hint')}
                value={data.isOfficial}
                disabled={!shareEditable}
                onChange={onToggleOfficial}
                accent={accent}
              />
              <ToggleRow
                label={t('alineacion.share_label')}
                hint={t('alineacion.share_hint')}
                value={data.visibility === 'team'}
                disabled={!shareEditable}
                onChange={onToggleShare}
                accent={accent}
              />
            </View>

            {/* Tablero: campo + banquillo, con drag. */}
            <LineupBoard
              formation={formation}
              positions={positions}
              labelOf={labelOf}
              dorsalOf={dorsalOf}
              slotLabelOf={slotLabelOf}
              editable={editable}
              savingIds={savingIds}
              chipColor={accent}
              benchTitle={t('alineacion.bench')}
              benchEmptyText={t('alineacion.app_bench_empty')}
              onDrop={onDrop}
              hoverCode={hover.code}
              hoverBench={hover.bench}
              hoverDiscarded={hover.discarded ?? false}
              onHoverChange={setHover}
              selectedId={selected}
              onTap={onTap}
              discarded={
                data.writesCallup
                  ? data.discarded.map((d) => ({
                      playerId: d.playerId,
                      label: labelOf(d.playerId),
                      dorsal: dorsalOf(d.playerId),
                      note: reasonLabel(d.reason),
                    }))
                  : null
              }
              discardedTitle={t('alineacion.discarded_panel')}
              discardedEmptyText={t('alineacion.discarded_empty')}
              discardedHint={t('alineacion.discarded_hint')}
            />

            {/* Punto 4 — motivo del descarte, como el diálogo de la web. */}
            {pendingDiscard ? (
              <View className="gap-2 rounded-2xl border border-red-200 bg-red-50 p-4">
                <Text className="text-sm font-semibold text-[#0F1B2E]">
                  {t('alineacion.discard_reason_title')} · {labelOf(pendingDiscard)}
                </Text>
                <Text className="text-xs text-zinc-500">{t('alineacion.discard_reason_body')}</Text>
                <View className="flex-row flex-wrap gap-2">
                  {DISCARD_REASONS.map((r) => {
                    const on = r === discardReason;
                    return (
                      <Pressable
                        key={r}
                        onPress={() => setDiscardReason(r)}
                        className="rounded-full px-3 py-1.5 active:opacity-70"
                        style={{
                          backgroundColor: on ? '#3f3f46' : '#fff',
                          borderWidth: on ? 0 : 1,
                          borderColor: '#e4e4e7',
                        }}
                      >
                        <Text
                          className={
                            on ? 'text-xs font-semibold text-white' : 'text-xs text-zinc-600'
                          }
                        >
                          {t(`alineacion.out_reason.${r}`)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View className="flex-row justify-end gap-2">
                  <Pressable
                    onPress={() => setPendingDiscard(null)}
                    className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 active:opacity-70"
                  >
                    <Text className="text-xs text-zinc-600">{t('alineacion.cancel')}</Text>
                  </Pressable>
                  <Pressable
                    disabled={!editable}
                    onPress={() => {
                      const pid = pendingDiscard;
                      setPendingDiscard(null);
                      void writeDecision(pid, 'discarded', discardReason);
                    }}
                    className="rounded-full bg-red-600 px-3 py-1.5 active:opacity-70"
                    style={{ opacity: editable ? 1 : 0.4 }}
                  >
                    <Text className="text-xs font-semibold text-white">
                      {t('alineacion.discard_confirm')}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <Text className="text-center text-[11px] text-zinc-400">
              {!editable
                ? t('alineacion.readonly_hint')
                : selected
                  ? t('alineacion.app_tap_selected', { name: labelOf(selected) })
                  : t('alineacion.edit_hint')}
            </Text>
          </>
        )}
      </ScrollView>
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

function ToggleRow({
  label,
  hint,
  value,
  disabled,
  onChange,
  accent,
}: {
  label: string;
  hint: string;
  value: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
  accent: string;
}) {
  return (
    <View className="flex-row items-start gap-3">
      <View className="flex-1">
        <Text className="text-sm font-medium text-[#0F1B2E]">{label}</Text>
        <Text className="mt-0.5 text-xs text-zinc-400">{hint}</Text>
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: accent }}
      />
    </View>
  );
}
