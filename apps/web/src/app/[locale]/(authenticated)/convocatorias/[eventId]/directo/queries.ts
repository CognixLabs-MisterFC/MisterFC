/**
 * F7.2 — Carga de la pantalla de toma de datos en directo del partido.
 *
 * Permission gate autoritativo vía RPC `user_can_record_match` (mismo helper SQL
 * que la RLS de F7.1): cuerpo técnico del equipo (principal o ayudante) + admin/
 * coord. Admite eventos `match` Y `friendly` (decisión spec §5.2).
 *
 * Esta subfase (7.2) es SOLO el armazón de la pantalla: no registra eventos. Para
 * pintar el campo se muestra el ONCE de la alineación oficial (si existe) como
 * estado inicial visible. La toma de datos real (drag de eventos, cronómetro
 * avanzado, congelar el once) llega en 7.3+. Las fotos del bucket privado se
 * firman aquí (TTL corto) igual que en el editor de alineación.
 */

import {
  createSupabaseServerClient,
  DEFAULT_REGIME,
  defaultLineupDraft,
  getFormation,
  isManageableMatchType,
  isOwnGoal,
  type ClockPeriod,
  type ManageableMatchType,
  type LivePositions,
  type PeriodKind,
  type SubstitutionRegime,
  type TeamFormat,
  asPeriodCount,
  type PeriodCount,
} from '@misterfc/core';
import { createCookieAdapter } from '@/lib/supabase-cookies';

const PHOTO_TTL_SECONDS = 3600;

/** Evento propio ya registrado, para la lista de "últimos eventos" (F7.3/7.4). */
export type LiveMatchEvent = {
  id: string;
  type:
    | 'goal'
    | 'assist'
    | 'yellow_card'
    | 'red_card'
    | 'corner'
    | 'foul'
    | 'offside'
    | 'shot'
    | 'penalty';
  /** null en eventos sobre el campo (7.4): se ubican por coordenadas, sin jugador. */
  playerId: string | null;
  playerLabel: string;
  dorsal: number | null;
  clockSeconds: number;
  displayMinute: number | null;
  period: PeriodKind;
  /** F7.7c — `metadata.outcome` de un `penalty` (marcado/parado/fuera). */
  outcome: string | null;
  /** F7.4b — `metadata.foul_kind` de un `foul` (committed/received). */
  foulKind: string | null;
  /** F7.4b — `metadata.corner_side` de un `corner` (for/against). */
  cornerSide: string | null;
  /**
   * Dorsal del rival en una fila NUESTRA: solo el AUTOGOL DEL RIVAL (mig
   * 20261134000000), un gol que nos suma metido por uno de ellos. Opcional porque las
   * filas optimistas de esta pantalla nunca lo llevan.
   */
  rivalDorsal?: number | null;
};

/**
 * F7.8 — Evento propio CONTABLE para la tabla de stats por jugador (gol,
 * asistencia, tarjetas). Lista COMPLETA (sin el `limit` de `recentEvents`, que es
 * solo display) para que goles/tarjetas/minutos no se trunquen. El `red_card`
 * además cierra el tramo de minutos del jugador (§6).
 */
export type LiveStatEvent = {
  id: string;
  type: 'goal' | 'assist' | 'yellow_card' | 'red_card' | 'penalty';
  playerId: string | null;
  clockSeconds: number;
  /** F7.7c — `metadata.outcome` de un `penalty` (un 'scored' cuenta como gol). */
  outcome: string | null;
};

export type LiveFieldPlayer = {
  playerId: string;
  label: string;
  dorsal: number | null;
  photoUrl: string | null;
  positionCode: string | null;
  xPct: number | null;
  yPct: number | null;
};

/** Suplente de la alineación oficial (banquillo, F7.5). */
export type LiveBenchPlayer = {
  playerId: string;
  label: string;
  dorsal: number | null;
  photoUrl: string | null;
};

/**
 * Evento del RIVAL ya registrado (F7.6). El rival no tiene roster (§3.4): se
 * identifica por dorsal + nota libre. `side='rival'`.
 */
export type LiveRivalEvent = {
  id: string;
  type:
    | 'goal'
    | 'yellow_card'
    | 'red_card'
    | 'foul'
    | 'corner'
    | 'offside'
    | 'shot'
    | 'penalty';
  dorsal: number | null;
  /**
   * AUTOGOL: nombre de NUESTRO jugador que lo marcó (`isOwnGoal`). Solo en goles del
   * rival; en el resto es null y el actor es el dorsal. El panel del rival tiene que
   * saberlo o pintaría un `#` sin número.
   */
  ownGoalLabel: string | null;
  note: string | null;
  clockSeconds: number;
  displayMinute: number | null;
  period: PeriodKind;
  /** F7.7c — `metadata.outcome` de un `penalty` del rival (marcado/parado/fuera). */
  outcome: string | null;
};

/**
 * F7.4b — evento de equipo CONTABLE (falta/córner) para los contadores. Lista
 * completa (sin el `limit` de `recentEvents`). La falta lleva `playerId` (quien
 * la comete o la recibe) y `foulKind`; el córner, `cornerSide`.
 */
export type LiveTeamEvent = {
  id: string;
  type: 'foul' | 'corner';
  playerId: string | null;
  foulKind: string | null;
  cornerSide: string | null;
  clockSeconds: number;
};

/**
 * F7.7c — lanzamiento de la TANDA de penaltis (desempate, `shootout_penalty`).
 * De nuestro bando (`playerId`) o del rival (`dorsal`). NO cuenta como gol del
 * partido ni suma minutos; su marcador es aparte.
 */
export type LiveShootoutKick = {
  id: string;
  side: 'own' | 'rival';
  playerId: string | null;
  dorsal: number | null;
  outcome: string | null;
  clockSeconds: number;
};

/**
 * Cambio de formación en directo (F7.6b) para "Últimos eventos". Fuente única:
 * match_events type='formation_change' con metadata {from,to} (ver §7.6b ter).
 */
export type LiveFormationChange = {
  id: string;
  from: string | null;
  to: string;
  clockSeconds: number;
  displayMinute: number | null;
  period: PeriodKind;
};

/**
 * F7.9 — entrada de la LÍNEA DE TIEMPO editable: una fila de `match_events`
 * (propia o rival, cualquier tipo) con todo lo necesario para mostrarla, editarla
 * y borrarla. Es la lista COMPLETA, en orden cronológico (clock_seconds asc). La
 * edición muta `match_events`; minutos/marcador/contadores/expulsiones se
 * rederivan de aquí (no hay estado paralelo).
 */
export type TimelineEntry = {
  id: string;
  side: 'own' | 'rival';
  type: string;
  /** Jugador propio (null en rival y en eventos por ubicación). */
  playerId: string | null;
  playerLabel: string | null;
  dorsal: number | null;
  /** Dorsal del rival (side='rival'). */
  rivalDorsal: number | null;
  /** Sustitución: el que ENTRA. */
  relatedPlayerId: string | null;
  relatedPlayerLabel: string | null;
  clockSeconds: number;
  displayMinute: number | null;
  period: PeriodKind;
  outcome: string | null;
  foulKind: string | null;
  cornerSide: string | null;
  note: string | null;
  /** formation_change: metadata.from / metadata.to. */
  formationFrom: string | null;
  formationTo: string | null;
};

/** F7.9 — jugador del roster (convocatoria) para los selectores de la línea. */
export type RosterPlayer = {
  playerId: string;
  label: string;
  dorsal: number | null;
};

/**
 * F7.13 (mejora) — comentario de jugador (player_notes) ORIGINADO en este partido
 * (match_event_id = este evento). Staff-only (RLS user_can_access_player_notes).
 */
export type PlayerComment = {
  id: string;
  playerId: string;
  playerLabel: string;
  dorsal: number | null;
  note: string;
  authorName: string | null;
  createdAt: string;
};

/** F7.11 — rival destacado de este partido: dorsal + nota (rápido, duro…). */
export type RivalHighlight = {
  dorsal: number;
  note: string;
};

/** Sustitución registrada (F7.5): SALE `out`, ENTRA `in`, con nombres. */
export type LiveSubstitution = {
  id: string;
  outId: string;
  inId: string;
  outLabel: string;
  inLabel: string;
  clockSeconds: number;
  displayMinute: number | null;
  period: PeriodKind;
};

export type MatchLiveData = {
  event: {
    id: string;
    teamId: string;
    title: string;
    type: ManageableMatchType;
    /** F13B (fix acceso directo) — cabecera del torneo si es sub-partido; null si no. */
    tournamentId: string | null;
    opponentName: string | null;
    startsAt: string;
    teamName: string;
    teamColor: string;
    categoryName: string;
    categorySeason: string;
    format: TeamFormat;
    /**
     * Duración SUGERIDA de cada tiempo (min), de la categoría del equipo
     * (F4.9). El reloj no la impone (el operador prolonga libremente), solo la
     * muestra como referencia (§3.2/§6). Depende de la categoría: Alevín 30,
     * juvenil/amateur 45… nunca un valor fijo.
     */
    halfDurationMinutes: number;
    periodCount: PeriodCount;
  };
  /** Formación del once mostrado (oficial si existe; si no, default de la modalidad). */
  formationCode: string;
  /** Once titular para pintar el campo (vacío si no hay alineación oficial todavía). */
  fieldPlayers: LiveFieldPlayer[];
  /** ¿Existe alineación oficial? (UI muestra aviso si no.) */
  hasOfficialLineup: boolean;
  /** Estado de la sesión de captura (F7.7). 'not_started' si aún no hay fila. */
  matchStatus: 'not_started' | 'live' | 'closed';
  /**
   * Periodos del reloj (F7.7, §3.2/§6). El cliente reconstruye el cronómetro a
   * partir de estas filas → sobrevive a recargas. Vacío hasta "Iniciar partido".
   */
  periods: ClockPeriod[];
  /**
   * Eventos propios sobre jugador ya registrados (F7.3), más recientes primero.
   * Solo lectura aquí (editar/borrar es la línea de tiempo, 7.9).
   */
  recentEvents: LiveMatchEvent[];
  /** Suplentes de la alineación oficial (banquillo, F7.5). */
  benchPlayers: LiveBenchPlayer[];
  /** Sustituciones registradas (F7.5), orden cronológico (clock_seconds asc). */
  substitutions: LiveSubstitution[];
  /** Jugadores marcados AUSENTES para este partido (F7.5, match_absences). */
  absentIds: string[];
  /** Eventos del RIVAL (F7.6), más recientes primero. */
  rivalEvents: LiveRivalEvent[];
  /**
   * F7.6c — régimen de cambios del equipo (categoría + división): tipo
   * (rolling/limited), tope (maxSubs) y reentrada. Lo usa `deriveSquad`
   * (reentrada), el tope de cambios y el indicador "Cambios corridos / n/7".
   */
  regime: SubstitutionRegime;
  /**
   * F7.6b — formación EN JUEGO ahora (null → la oficial de F6). Se cambia en
   * directo y persiste en match_state.
   */
  liveFormationCode: string | null;
  /**
   * F7.6b — posiciones vivas por jugador (override sobre el slot oficial), de
   * mover jugadores / cambiar formación. Persiste e hidrata.
   */
  livePositions: LivePositions;
  /** F7.6b — cambios de formación en directo (para "Últimos eventos"). */
  formationChanges: LiveFormationChange[];
  /**
   * F7.8 — once inicial congelado (match_starters): base del cálculo de minutos
   * (§6). Un titular cuenta desde el pitido (clock 0).
   */
  starterIds: string[];
  /**
   * F7.8 — eventos propios CONTABLES (gol/asistencia/tarjetas + penaltis), lista
   * completa para la tabla de tiempo de juego y stats por jugador. Vista
   * calculada, no materializa nada (eso es 7.10).
   */
  statEvents: LiveStatEvent[];
  /** F7.7c — lanzamientos de la TANDA de penaltis (ambos bandos), orden cronológico. */
  shootoutKicks: LiveShootoutKick[];
  /**
   * F7.4b — eventos de equipo (faltas/córners) COMPLETOS para los contadores
   * (faltas propias/recibidas, córners a favor/en contra). Derivado, sobrevive a F5.
   */
  teamEvents: LiveTeamEvent[];
  /**
   * F7.9 — LÍNEA DE TIEMPO completa (todos los eventos, ambos bandos), orden
   * cronológico. Fuente única para editar/borrar/añadir; todo lo demás se rederiva.
   */
  timeline: TimelineEntry[];
  /** F7.9 — roster (convocatoria: campo + banquillo) para los selectores de jugador. */
  rosterPlayers: RosterPlayer[];
  /** F7.11 — rivales destacados de este partido (dorsal + nota), orden por dorsal. */
  rivalHighlights: RivalHighlight[];
  /** F7.11 — notas generales del partido (match_state.post_match_notes). */
  matchNotes: string;
  /** F7.13 — comentarios de jugadores originados en este partido (staff-only). */
  playerComments: PlayerComment[];
};

export async function loadMatchLive(
  clubId: string,
  eventId: string,
): Promise<MatchLiveData | null> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const { data: ev } = await supabase
    .from('events')
    .select(
      `id, club_id, team_id, type, tournament_id, title, opponent_name, starts_at,
       teams!inner(name, color, format, division, season, categories!inner(name, half_duration_minutes, kind, period_count))`,
    )
    .eq('id', eventId)
    .maybeSingle();
  if (!ev) return null;
  if ((ev.club_id as string) !== clubId) return null;
  // F7 admite partido, amistoso y torneo (no entrenamientos ni otros).
  if (!isManageableMatchType(ev.type as string)) return null;
  if (ev.team_id == null) return null;

  type EventShape = {
    id: string;
    team_id: string;
    type: ManageableMatchType;
    tournament_id: string | null;
    title: string;
    opponent_name: string | null;
    starts_at: string;
    teams: {
      name: string;
      color: string;
      format: TeamFormat;
      division: string | null;
      season: string;
      categories: {
        name: string;
        half_duration_minutes: number | null;
        period_count: number | null;
        kind: string | null;
      };
    };
  };
  const event = ev as unknown as EventShape;

  // Permiso autoritativo (mismo helper que la RLS de F7.1).
  const { data: canRecord } = await supabase.rpc('user_can_record_match', {
    p_event_id: eventId,
  });
  if (canRecord !== true) return null;

  // Alineación oficial → once titular para pintar el campo.
  const { data: officialRow } = await supabase
    .from('lineups')
    .select('id, formation_code')
    .eq('event_id', eventId)
    .eq('is_official', true)
    .maybeSingle();

  let formationCode = officialRow?.formation_code ?? null;
  let fieldPlayers: LiveFieldPlayer[] = [];
  let benchPlayers: LiveBenchPlayer[] = [];

  if (officialRow) {
    const lineupId = officialRow.id as string;
    // F7.5: cargamos campo Y banquillo (location in field/bench) de una vez.
    const { data: posRows } = await supabase
      .from('lineup_positions')
      .select(
        `player_id, position_code, x_pct, y_pct, location,
         players!inner(first_name, last_name, dorsal, photo_url)`,
      )
      .eq('lineup_id', lineupId)
      .in('location', ['field', 'bench']);

    type PosShape = {
      player_id: string;
      position_code: string | null;
      x_pct: number | string | null;
      y_pct: number | string | null;
      location: 'field' | 'bench';
      players: {
        first_name: string;
        last_name: string | null;
        dorsal: number | null;
        photo_url: string | null;
      };
    };
    const raw = (posRows ?? []).map((p) => p as unknown as PosShape);

    // Firmar fotos (bucket privado) en lote (campo + banquillo).
    const photoPaths = raw
      .map((r) => r.players.photo_url)
      .filter((p): p is string => p != null);
    const signed = new Map<string, string>();
    if (photoPaths.length > 0) {
      const { data: signedList } = await supabase.storage
        .from('player-photos')
        .createSignedUrls(photoPaths, PHOTO_TTL_SECONDS);
      for (const s of signedList ?? []) {
        if (s.signedUrl && s.path) signed.set(s.path, s.signedUrl);
      }
    }

    const labelOf = (r: PosShape) =>
      r.players.last_name || r.players.first_name || r.player_id.slice(0, 4);
    const photoOf = (r: PosShape) =>
      r.players.photo_url ? (signed.get(r.players.photo_url) ?? null) : null;

    fieldPlayers = raw
      .filter((r) => r.location === 'field')
      .map((r) => ({
        playerId: r.player_id,
        label: labelOf(r),
        dorsal: r.players.dorsal,
        photoUrl: photoOf(r),
        positionCode: r.position_code,
        xPct: r.x_pct == null ? null : Number(r.x_pct),
        yPct: r.y_pct == null ? null : Number(r.y_pct),
      }));

    benchPlayers = raw
      .filter((r) => r.location === 'bench')
      .map((r) => ({
        playerId: r.player_id,
        label: labelOf(r),
        dorsal: r.players.dorsal,
        photoUrl: photoOf(r),
      }))
      .sort((a, b) => (a.dorsal ?? 99) - (b.dorsal ?? 99));
  }

  // Sin formación oficial: default de la modalidad (campo vacío pero coherente).
  if (!formationCode || !getFormation(formationCode)) {
    formationCode = defaultLineupDraft(event.teams.format).formationCode;
  }

  // Estado de la sesión + reloj (F7.7). El cliente reconstruye el cronómetro
  // desde `periods` (recuperable tras recarga, §6).
  const { data: stateRow } = await supabase
    .from('match_state')
    .select('status, live_formation_code, live_positions, post_match_notes')
    .eq('event_id', eventId)
    .maybeSingle();
  const matchStatus =
    (stateRow?.status as 'not_started' | 'live' | 'closed' | undefined) ??
    'not_started';
  // F7.6b — estado táctico vivo (formación + posiciones movidas), para hidratar
  // el campo tras recargar/volver. Override sobre el slot oficial.
  const liveFormationCode = (stateRow?.live_formation_code as string | null) ?? null;
  const livePositions = (stateRow?.live_positions as LivePositions | null) ?? {};

  const { data: periodRows } = await supabase
    .from('match_periods')
    .select(
      'period, ordinal, base_offset_seconds, accumulated_seconds, running, last_started_at, ended',
    )
    .eq('event_id', eventId)
    .order('ordinal', { ascending: true });
  const periods: ClockPeriod[] = (periodRows ?? []).map((r) => ({
    period: r.period as PeriodKind,
    ordinal: r.ordinal as number,
    baseOffsetSeconds: r.base_offset_seconds as number,
    accumulatedSeconds: r.accumulated_seconds as number,
    running: r.running as boolean,
    lastStartedAt: (r.last_started_at as string | null) ?? null,
    ended: r.ended as boolean,
  }));

  // Eventos propios ya registrados (F7.3 sobre jugador + F7.4 sobre campo),
  // recientes primero. Excluye 'substitution' (es 7.5, otra UI).
  const DISPLAY_EVENT_TYPES = [
    'goal',
    'assist',
    'yellow_card',
    'red_card',
    'corner',
    'foul',
    'offside',
    'shot',
    'penalty',
  ];
  // OJO: match_events tiene DOS FKs a players (player_id y related_player_id),
  // así que el embed `players(...)` es AMBIGUO y PostgREST lo rechaza (PGRST201)
  // → data null → lista vacía. Hay que desambiguar por el FK de player_id.
  const { data: eventRows, error: eventRowsError } = await supabase
    .from('match_events')
    .select(
      `id, type, player_id, rival_dorsal, clock_seconds, display_minute, period, metadata,
       players!match_events_player_id_fkey(first_name, last_name, dorsal)`,
    )
    .eq('event_id', eventId)
    .eq('side', 'own')
    .in('type', DISPLAY_EVENT_TYPES)
    .order('clock_seconds', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(30);
  // No tragar el fallo en silencio: si la carga de eventos falla, que quede en
  // los logs del servidor (antes esto enmascaraba el embed ambiguo → lista vacía).
  if (eventRowsError) {
    console.error('[directo] error cargando match_events:', eventRowsError);
  }

  type EventRowShape = {
    id: string;
    type: LiveMatchEvent['type'];
    player_id: string | null;
    rival_dorsal: number | null;
    clock_seconds: number;
    display_minute: number | null;
    period: PeriodKind;
    metadata: { outcome?: string; foul_kind?: string; corner_side?: string } | null;
    players: {
      first_name: string;
      last_name: string | null;
      dorsal: number | null;
    } | null;
  };
  const recentEvents: LiveMatchEvent[] = (eventRows ?? []).map((row) => {
    const r = row as unknown as EventRowShape;
    const label =
      r.players?.last_name ||
      r.players?.first_name ||
      (r.player_id ? r.player_id.slice(0, 4) : '—');
    return {
      id: r.id,
      type: r.type,
      playerId: r.player_id,
      playerLabel: label,
      dorsal: r.players?.dorsal ?? null,
      clockSeconds: r.clock_seconds,
      displayMinute: r.display_minute,
      period: r.period,
      outcome: r.metadata?.outcome ?? null,
      foulKind: r.metadata?.foul_kind ?? null,
      cornerSide: r.metadata?.corner_side ?? null,
      rivalDorsal: r.rival_dorsal,
    };
  });

  // Sustituciones (F7.5): orden cronológico (asc) para derivar campo/banquillo.
  // Embed desambiguado de los DOS jugadores (sale=player_id, entra=related).
  const { data: subRows, error: subErr } = await supabase
    .from('match_events')
    .select(
      `id, player_id, related_player_id, clock_seconds, display_minute, period,
       out:players!match_events_player_id_fkey(first_name, last_name, dorsal),
       in:players!match_events_related_player_id_fkey(first_name, last_name, dorsal)`,
    )
    .eq('event_id', eventId)
    .eq('side', 'own')
    .eq('type', 'substitution')
    .order('clock_seconds', { ascending: true });
  if (subErr) console.error('[directo] error cargando sustituciones:', subErr);

  type PlayerMini = { first_name: string; last_name: string | null; dorsal: number | null } | null;
  type SubRowShape = {
    id: string;
    player_id: string | null;
    related_player_id: string | null;
    clock_seconds: number;
    display_minute: number | null;
    period: PeriodKind;
    out: PlayerMini;
    in: PlayerMini;
  };
  const nameOf = (p: PlayerMini, fallback: string | null) =>
    p?.last_name || p?.first_name || (fallback ? fallback.slice(0, 4) : '—');
  const substitutions: LiveSubstitution[] = (subRows ?? [])
    .map((row) => row as unknown as SubRowShape)
    .filter((r) => r.player_id && r.related_player_id)
    .map((r) => ({
      id: r.id,
      outId: r.player_id as string,
      inId: r.related_player_id as string,
      outLabel: nameOf(r.out, r.player_id),
      inLabel: nameOf(r.in, r.related_player_id),
      clockSeconds: r.clock_seconds,
      displayMinute: r.display_minute,
      period: r.period,
    }));

  // Ausencias (F7.5, match_absences).
  const { data: absRows } = await supabase
    .from('match_absences')
    .select('player_id')
    .eq('event_id', eventId);
  const absentIds = (absRows ?? []).map((r) => r.player_id as string);

  // F7.8 — once inicial congelado (match_starters): base de los minutos (§6).
  const { data: starterRows } = await supabase
    .from('match_starters')
    .select('player_id')
    .eq('event_id', eventId);
  const starterIds = (starterRows ?? []).map((r) => r.player_id as string);

  // F7.8 — eventos propios CONTABLES (gol/asistencia/tarjetas), COMPLETOS (sin
  // limit, a diferencia de recentEvents que es solo display). Alimentan la tabla
  // de tiempo de juego (red_card cierra el tramo) y los conteos por jugador.
  const STAT_EVENT_TYPES = [
    'goal',
    'assist',
    'yellow_card',
    'red_card',
    'penalty',
  ];
  const { data: statRows, error: statErr } = await supabase
    .from('match_events')
    .select('id, type, player_id, clock_seconds, metadata')
    .eq('event_id', eventId)
    .eq('side', 'own')
    .in('type', STAT_EVENT_TYPES);
  if (statErr) console.error('[directo] error cargando stats de jugador:', statErr);
  const statEvents: LiveStatEvent[] = (statRows ?? []).map((r) => ({
    id: r.id as string,
    type: r.type as LiveStatEvent['type'],
    playerId: (r.player_id as string | null) ?? null,
    clockSeconds: r.clock_seconds as number,
    outcome: ((r.metadata as { outcome?: string } | null)?.outcome) ?? null,
  }));

  // F7.7c — lanzamientos de la TANDA (ambos bandos), orden cronológico.
  const { data: shootoutRows, error: shootoutErr } = await supabase
    .from('match_events')
    .select('id, side, player_id, rival_dorsal, metadata, clock_seconds')
    .eq('event_id', eventId)
    .eq('type', 'shootout_penalty')
    .order('clock_seconds', { ascending: true })
    .order('created_at', { ascending: true });
  if (shootoutErr) console.error('[directo] error cargando tanda:', shootoutErr);
  const shootoutKicks: LiveShootoutKick[] = (shootoutRows ?? []).map((r) => ({
    id: r.id as string,
    side: r.side as 'own' | 'rival',
    playerId: (r.player_id as string | null) ?? null,
    dorsal: (r.rival_dorsal as number | null) ?? null,
    outcome: ((r.metadata as { outcome?: string } | null)?.outcome) ?? null,
    clockSeconds: r.clock_seconds as number,
  }));

  // F7.4b — faltas/córners propios COMPLETOS (sin limit) para los contadores.
  const { data: teamRows, error: teamErr } = await supabase
    .from('match_events')
    .select('id, type, player_id, metadata, clock_seconds')
    .eq('event_id', eventId)
    .eq('side', 'own')
    .in('type', ['foul', 'corner']);
  if (teamErr) console.error('[directo] error cargando faltas/córners:', teamErr);
  const teamEvents: LiveTeamEvent[] = (teamRows ?? []).map((r) => {
    const meta = (r.metadata as { foul_kind?: string; corner_side?: string } | null) ?? null;
    return {
      id: r.id as string,
      type: r.type as 'foul' | 'corner',
      playerId: (r.player_id as string | null) ?? null,
      foulKind: meta?.foul_kind ?? null,
      cornerSide: meta?.corner_side ?? null,
      clockSeconds: r.clock_seconds as number,
    };
  });

  // Eventos del RIVAL (F7.6): por dorsal + nota libre (metadata.note), recientes
  // primero. Sin embed de players (el rival no tiene roster, §3.4).
  const RIVAL_DISPLAY_TYPES = [
    'goal',
    'yellow_card',
    'red_card',
    'foul',
    'corner',
    'offside',
    'shot',
    'penalty',
  ];
  // El `player_id` + su nombre van en el select por el AUTOGOL: un gol del rival
  // marcado por los nuestros lleva jugador y NO lleva dorsal (mig 20261128000000).
  // El embed se desambigua por el FK de `player_id` (hay dos FKs a players).
  const { data: rivalRows, error: rivalErr } = await supabase
    .from('match_events')
    .select(
      `id, type, rival_dorsal, player_id, metadata, clock_seconds, display_minute, period,
       actor:players!match_events_player_id_fkey(first_name, last_name)`,
    )
    .eq('event_id', eventId)
    .eq('side', 'rival')
    .in('type', RIVAL_DISPLAY_TYPES)
    .order('clock_seconds', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(60);
  if (rivalErr) console.error('[directo] error cargando eventos rival:', rivalErr);

  type RivalRowShape = {
    id: string;
    type: LiveRivalEvent['type'];
    rival_dorsal: number | null;
    player_id: string | null;
    metadata: { note?: string; outcome?: string } | null;
    clock_seconds: number;
    display_minute: number | null;
    period: PeriodKind;
    actor: { first_name: string; last_name: string | null } | null;
  };
  const rivalEvents: LiveRivalEvent[] = (rivalRows ?? []).map((row) => {
    const r = row as unknown as RivalRowShape;
    const autogol = isOwnGoal({ side: 'rival', type: r.type, playerId: r.player_id });
    return {
      id: r.id,
      type: r.type,
      dorsal: r.rival_dorsal,
      ownGoalLabel: autogol
        ? r.actor?.last_name || r.actor?.first_name || '—'
        : null,
      note: r.metadata?.note ?? null,
      clockSeconds: r.clock_seconds,
      displayMinute: r.display_minute,
      period: r.period,
      outcome: r.metadata?.outcome ?? null,
    };
  });

  // Cambios de formación (F7.6b) → "Últimos eventos". FUENTE ÚNICA: match_events
  // type='formation_change' con metadata {from,to}. Más recientes primero.
  const { data: fcRows, error: fcErr } = await supabase
    .from('match_events')
    .select('id, metadata, clock_seconds, display_minute, period')
    .eq('event_id', eventId)
    .eq('side', 'own')
    .eq('type', 'formation_change')
    .order('clock_seconds', { ascending: false })
    .order('created_at', { ascending: false });
  if (fcErr) console.error('[directo] error cargando cambios de formación:', fcErr);

  type FcRowShape = {
    id: string;
    metadata: { from?: string | null; to?: string } | null;
    clock_seconds: number;
    display_minute: number | null;
    period: PeriodKind;
  };
  const formationChanges: LiveFormationChange[] = (fcRows ?? []).map((row) => {
    const r = row as unknown as FcRowShape;
    return {
      id: r.id,
      from: r.metadata?.from ?? null,
      to: r.metadata?.to ?? '—',
      clockSeconds: r.clock_seconds,
      displayMinute: r.display_minute,
      period: r.period,
    };
  });

  // F7.9 — LÍNEA DE TIEMPO completa: TODOS los eventos del partido (ambos bandos,
  // cualquier tipo), orden cronológico (clock asc). Embeds desambiguados de los
  // dos jugadores (actor=player_id, related=related_player_id). Sin limit: es la
  // fuente para editar/borrar/añadir y para rederivar todo.
  const { data: tlRows, error: tlErr } = await supabase
    .from('match_events')
    .select(
      `id, side, type, player_id, rival_dorsal, related_player_id,
       clock_seconds, display_minute, period, metadata,
       actor:players!match_events_player_id_fkey(first_name, last_name, dorsal),
       related:players!match_events_related_player_id_fkey(first_name, last_name, dorsal)`,
    )
    .eq('event_id', eventId)
    .order('clock_seconds', { ascending: true })
    .order('created_at', { ascending: true });
  if (tlErr) console.error('[directo] error cargando línea de tiempo:', tlErr);

  type TlRowShape = {
    id: string;
    side: 'own' | 'rival';
    type: string;
    player_id: string | null;
    rival_dorsal: number | null;
    related_player_id: string | null;
    clock_seconds: number;
    display_minute: number | null;
    period: PeriodKind;
    metadata: {
      outcome?: string;
      foul_kind?: string;
      corner_side?: string;
      note?: string;
      from?: string | null;
      to?: string;
    } | null;
    actor: { first_name: string; last_name: string | null; dorsal: number | null } | null;
    related: { first_name: string; last_name: string | null; dorsal: number | null } | null;
  };
  const labelOfMini = (
    p: { first_name: string; last_name: string | null } | null,
    fallback: string | null,
  ) => p?.last_name || p?.first_name || (fallback ? fallback.slice(0, 4) : null);
  const timeline: TimelineEntry[] = (tlRows ?? []).map((row) => {
    const r = row as unknown as TlRowShape;
    return {
      id: r.id,
      side: r.side,
      type: r.type,
      playerId: r.player_id,
      playerLabel: labelOfMini(r.actor, r.player_id),
      dorsal: r.actor?.dorsal ?? null,
      rivalDorsal: r.rival_dorsal,
      relatedPlayerId: r.related_player_id,
      relatedPlayerLabel: labelOfMini(r.related, r.related_player_id),
      clockSeconds: r.clock_seconds,
      displayMinute: r.display_minute,
      period: r.period,
      outcome: r.metadata?.outcome ?? null,
      foulKind: r.metadata?.foul_kind ?? null,
      cornerSide: r.metadata?.corner_side ?? null,
      note: r.metadata?.note ?? null,
      formationFrom: r.metadata?.from ?? null,
      formationTo: r.metadata?.to ?? null,
    };
  });

  // F7.9 — roster para los selectores: la convocatoria (campo + banquillo de la
  // alineación oficial), deduplicado por jugador y ordenado por dorsal.
  const rosterMap = new Map<string, RosterPlayer>();
  for (const p of fieldPlayers) {
    rosterMap.set(p.playerId, { playerId: p.playerId, label: p.label, dorsal: p.dorsal });
  }
  for (const p of benchPlayers) {
    if (!rosterMap.has(p.playerId)) {
      rosterMap.set(p.playerId, { playerId: p.playerId, label: p.label, dorsal: p.dorsal });
    }
  }
  const rosterPlayers: RosterPlayer[] = [...rosterMap.values()].sort(
    (a, b) => (a.dorsal ?? 99) - (b.dorsal ?? 99),
  );

  // F7.11 — rivales destacados (dorsal + nota), orden por dorsal. Notas del
  // partido desde match_state.post_match_notes.
  const { data: highlightRows, error: hlErr } = await supabase
    .from('match_rival_highlights')
    .select('dorsal, note')
    .eq('event_id', eventId)
    .order('dorsal', { ascending: true });
  if (hlErr) console.error('[directo] error cargando rivales destacados:', hlErr);
  const rivalHighlights: RivalHighlight[] = (highlightRows ?? []).map((r) => ({
    dorsal: r.dorsal as number,
    note: r.note as string,
  }));
  const matchNotes = (stateRow?.post_match_notes as string | null) ?? '';

  // F7.13 (mejora) — comentarios de jugadores de ESTE partido (player_notes con
  // match_event_id = este evento). Staff-only por RLS (user_can_access_player_notes);
  // el embed desambigua el FK de autor. Nombre del jugador desde players.
  const { data: commentRows, error: commentsErr } = await supabase
    .from('player_notes')
    .select(
      `id, player_id, note, created_at,
       players!inner(first_name, last_name, dorsal),
       profiles!player_notes_author_profile_id_fkey(full_name)`,
    )
    .eq('match_event_id', eventId)
    .order('created_at', { ascending: false });
  if (commentsErr) console.error('[directo] error cargando comentarios de jugadores:', commentsErr);
  type CommentRowShape = {
    id: string;
    player_id: string;
    note: string;
    created_at: string;
    players: { first_name: string; last_name: string | null; dorsal: number | null } | null;
    profiles: { full_name: string | null } | null;
  };
  const playerComments: PlayerComment[] = (commentRows ?? []).map((row) => {
    const r = row as unknown as CommentRowShape;
    const label = r.players?.last_name || r.players?.first_name || r.player_id.slice(0, 4);
    return {
      id: r.id,
      playerId: r.player_id,
      playerLabel: label,
      dorsal: r.players?.dorsal ?? null,
      note: r.note,
      authorName: r.profiles?.full_name ?? null,
      createdAt: r.created_at,
    };
  });

  // F7.6c — régimen de cambios desde (categoría.kind, equipo.división) contra la
  // tabla de referencia. Sin fila → DEFAULT_REGIME, que es el RESTRICTIVO (7 sin
  // reentrada): el hueco en los datos falla del lado seguro, no del permisivo.
  let regime: SubstitutionRegime = DEFAULT_REGIME;
  const kind = event.teams.categories.kind;
  const division = event.teams.division;
  if (kind && division) {
    const { data: regimeRow } = await supabase
      .from('substitution_regimes')
      .select('regime_type, max_subs, allow_reentry')
      .eq('category_kind', kind)
      .eq('division', division)
      .maybeSingle();
    if (regimeRow) {
      regime = {
        type: regimeRow.regime_type as SubstitutionRegime['type'],
        maxSubs: (regimeRow.max_subs as number | null) ?? null,
        allowReentry: regimeRow.allow_reentry as boolean,
      };
    }
  }

  return {
    event: {
      id: event.id,
      teamId: event.team_id,
      title: event.title,
      type: event.type,
      tournamentId: event.tournament_id,
      opponentName: event.opponent_name,
      startsAt: event.starts_at,
      teamName: event.teams.name,
      teamColor: event.teams.color,
      categoryName: event.teams.categories.name,
      categorySeason: event.teams.season,
      format: event.teams.format,
      // La columna es NOT NULL default 45; el ?? es solo defensivo.
      halfDurationMinutes: event.teams.categories.half_duration_minutes ?? 45,
      periodCount: asPeriodCount(event.teams.categories.period_count),
    },
    formationCode,
    fieldPlayers,
    hasOfficialLineup: officialRow != null,
    matchStatus,
    periods,
    recentEvents,
    benchPlayers,
    substitutions,
    absentIds,
    rivalEvents,
    regime,
    liveFormationCode,
    livePositions,
    formationChanges,
    starterIds,
    statEvents,
    shootoutKicks,
    teamEvents,
    timeline,
    rosterPlayers,
    rivalHighlights,
    matchNotes,
    playerComments,
  };
}
