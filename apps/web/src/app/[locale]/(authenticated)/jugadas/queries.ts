/**
 * JR-1 — Queries de la biblioteca de jugadas (banco del club con ciclo, ADR-0019).
 *
 * Lee de `plays` CONFIANDO en la RLS por estado (JR-0): no reimplementa permisos.
 * La RLS decide QUÉ filas se ven (borrador→autor; propuesta/rechazada→autor∪
 * aprobador; publicada→todo el staff). Aquí solo se scopea al club y se aplican
 * los filtros de UI (búsqueda + estado). El playbook de familia (loadTeamPlaybook
 * / loadTeamPlay) sigue sobre `team_plays` (JR-2) y no cambia aquí.
 */

import {
  parsePlay,
  emptyPlay,
  createSupabaseServerClient,
  getCurrentUser,
  getTeamPlaybookFromClient,
  getTeamPlayFromClient,
  isStrategyType,
  type Play,
  type MethodologyStatus,
  type StrategyType,
  type PlaySignalId,
} from '@misterfc/core';
import { createCookieAdapter } from '@/lib/supabase-cookies';

// ── Biblioteca de jugadas (búsqueda + filtro por estado + paginación) ─────────
export const PLAYS_PAGE_SIZE = 20;

/** Filtro de estado de la UI: los 4 estados del ciclo + 'archived' (archived_at). */
export type PlayStatusFilter = MethodologyStatus | 'archived';

export type PlayListRow = {
  id: string;
  name: string | null;
  status: MethodologyStatus;
  /** Publicada y archivada (archived_at != null) → badge propio. */
  archived: boolean;
  frame_count: number;
  updated_at: string;
  /** ¿El usuario actual es el autor? (para gatear el borrado por fila; la RLS es el gate real). */
  is_owner: boolean;
};

export type PlayListFilters = {
  search: string;
  status: PlayStatusFilter | null;
};

export type PlayListResult = { plays: PlayListRow[]; total: number };

/**
 * Lista la biblioteca de jugadas del club, CONFIANDO en la RLS (JR-0: el staff ve
 * las publicadas; autor/aprobador ven además las del ciclo). Filtros por nombre
 * (ilike) y por estado; paginación con .range() + count exacto (patrón F2.10).
 * Orden por `updated_at` descendente. Por defecto excluye archivadas (salvo que el
 * filtro sea 'archived'). `proposedOnly` (cola de revisión) fuerza status='proposed'.
 */
export async function loadPlays(
  clubId: string,
  filters: PlayListFilters,
  page: number,
  proposedOnly = false,
): Promise<PlayListResult> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);
  const user = await getCurrentUser(adapter);

  let q = supabase
    .from('plays')
    .select('id, name, status, updated_at, play, owner_profile_id, archived_at', { count: 'exact' })
    .eq('club_id', clubId);

  if (proposedOnly) {
    // Cola de revisión: solo propuestas vivas.
    q = q.eq('status', 'proposed').is('archived_at', null);
  } else if (filters.status === 'archived') {
    q = q.not('archived_at', 'is', null);
  } else {
    q = q.is('archived_at', null);
    if (filters.status != null) q = q.eq('status', filters.status);
  }

  if (filters.search.trim().length > 0) {
    const escaped = filters.search.trim().replace(/[%_,]/g, (m) => `\\${m}`);
    q = q.ilike('name', `%${escaped}%`);
  }

  const from = (page - 1) * PLAYS_PAGE_SIZE;
  const to = from + PLAYS_PAGE_SIZE - 1;
  q = q.order('updated_at', { ascending: false }).range(from, to);

  const { data, count } = await q;

  const plays: PlayListRow[] = (data ?? []).map((p) => {
    const parsed = parsePlay(p.play);
    return {
      id: p.id as string,
      name: (p.name as string | null) ?? null,
      status: p.status as MethodologyStatus,
      archived: (p.archived_at as string | null) != null,
      frame_count: parsed.success ? parsed.data.frames.length : 0,
      updated_at: p.updated_at as string,
      is_owner: !!user && p.owner_profile_id === user.id,
    };
  });

  return { plays, total: count ?? 0 };
}

// ── Una jugada para el editor ────────────────────────────────────────────────
export type PlayForEdit = {
  id: string;
  name: string | null;
  description: string | null;
  status: MethodologyStatus;
  /** Publicada y archivada. */
  archived: boolean;
  /** Motivo del último rechazo (si status='rejected'). */
  rejection_reason: string | null;
  approved_at: string | null;
  approved_by_name: string | null;
  play: Play;
  /** Tipo de estrategia (null en jugadas previas; obligatorio en el editor). */
  strategy_type: StrategyType | null;
  is_owner: boolean;
  /** Si esta jugada es una PROPUESTA de cambios, id de la jugada publicada original. */
  source_play_id: string | null;
  /** Nombre de la jugada original (para el aviso "propuesta sobre «X»"). */
  source_name: string | null;
};

export async function loadPlayForEdit(clubId: string, id: string): Promise<PlayForEdit | null> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);
  const user = await getCurrentUser(adapter);

  const { data } = await supabase
    .from('plays')
    .select(
      `id, name, description, status, archived_at, rejection_reason, approved_at,
       owner_profile_id, play, strategy_type, source_play_id,
       approved_by_profile:profiles!plays_approved_by_fkey(full_name)`,
    )
    .eq('id', id)
    .eq('club_id', clubId)
    .maybeSingle();

  if (!data) return null;

  const parsed = parsePlay(data.play);
  const approver = data.approved_by_profile as { full_name: string | null } | null;

  // Si es una propuesta de cambios, resolvemos el nombre de la original (visible por
  // RLS: es publicada). Query aparte para no depender de un self-join de PostgREST.
  const sourcePlayId = (data.source_play_id as string | null) ?? null;
  let sourceName: string | null = null;
  if (sourcePlayId) {
    const { data: src } = await supabase
      .from('plays')
      .select('name')
      .eq('id', sourcePlayId)
      .maybeSingle();
    sourceName = (src?.name as string | null) ?? null;
  }

  return {
    id: data.id as string,
    name: (data.name as string | null) ?? null,
    description: (data.description as string | null) ?? null,
    status: data.status as MethodologyStatus,
    archived: (data.archived_at as string | null) != null,
    rejection_reason: (data.rejection_reason as string | null) ?? null,
    approved_at: (data.approved_at as string | null) ?? null,
    approved_by_name: approver?.full_name ?? null,
    // La forma fuerte está garantizada por parsePlay al guardar; si por lo que
    // fuese el jsonb no parsea, se cae a una jugada vacía válida (no rompe el UI).
    play: parsed.success ? parsed.data : emptyPlay(),
    strategy_type: (data.strategy_type as StrategyType | null) ?? null,
    is_owner: user?.id === (data.owner_profile_id as string),
    source_play_id: sourcePlayId,
    source_name: sourceName,
  };
}

/**
 * ¿El usuario puede crear/proponer jugadas en el club? (= helper SQL JR-0; lo usa la
 * página de edición para decidir si ofrecer "Proponer cambios" a un no-aprobador
 * sobre una jugada publicada). La RLS de INSERT sigue siendo el gate real.
 */
export async function userCanCreatePlays(clubId: string): Promise<boolean> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);
  const { data } = await supabase.rpc('user_can_create_plays', { p_club_id: clubId });
  return data === true;
}

// ── Playbook del equipo (JR-2, gestión por staff) ─────────────────────────────
export type TeamSelectedPlay = {
  play_id: string;
  name: string | null;
  frame_count: number;
  shared_with_family: boolean;
  /** Seña que ESTE equipo usa para la jugada (null = pendiente de elegir). */
  signal_id: PlaySignalId | null;
  /** Tipo de estrategia de la jugada del banco (null = jugada antigua sin tipo). */
  strategy_type: StrategyType | null;
  updated_at: string;
};

/**
 * JR-2 — Jugadas que un EQUIPO ha seleccionado del banco (todas, con su flag
 * shared_with_family), para que el staff gestione su playbook. La RLS de team_plays
 * (JR-0) decide quién ve qué: staff del equipo ∪ admin/coord ven TODAS; la familia
 * solo las compartidas (esta vista es para staff). Orden por jugada desc.
 */
export async function loadTeamSelectedPlays(teamId: string): Promise<TeamSelectedPlay[]> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const { data } = await supabase
    .from('team_plays')
    .select(
      'play_id, shared_with_family, signal_id, play:plays!inner(id, name, play, strategy_type, updated_at)',
    )
    .eq('team_id', teamId);

  const rows = (data ?? [])
    .map((tp) => {
      const p = tp.play as unknown as
        | {
            id: string;
            name: string | null;
            play: unknown;
            strategy_type: string | null;
            updated_at: string;
          }
        | null;
      if (!p) return null;
      const parsed = parsePlay(p.play);
      return {
        play_id: p.id,
        name: p.name ?? null,
        frame_count: parsed.success ? parsed.data.frames.length : 0,
        shared_with_family: tp.shared_with_family as boolean,
        signal_id: (tp.signal_id as PlaySignalId | null) ?? null,
        // Un valor fuera del catálogo se trata como «sin tipo»: solo sale en «Todas».
        strategy_type: isStrategyType(p.strategy_type) ? p.strategy_type : null,
        updated_at: p.updated_at,
      } satisfies TeamSelectedPlay;
    })
    .filter((r): r is TeamSelectedPlay => r != null);
  rows.sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  return rows;
}

export type AddablePlay = {
  id: string;
  name: string | null;
  frame_count: number;
  updated_at: string;
};

/** Tope de resultados del buscador del banco (set modesto por club; con búsqueda basta). */
export const ADDABLE_PLAYS_LIMIT = 50;

/**
 * JR-2 — Jugadas PUBLICADAS del banco del club (no archivadas) que el equipo AÚN NO
 * tiene en su playbook, para el añadir-del-banco del staff. Búsqueda por nombre.
 * La RLS deja ver las publicadas a todo el staff del club; aquí solo se scopea y se
 * excluyen las ya seleccionadas. Limitado a ADDABLE_PLAYS_LIMIT (con búsqueda basta).
 */
export async function loadAddablePublishedPlays(
  clubId: string,
  teamId: string,
  search: string,
): Promise<AddablePlay[]> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const { data: existing } = await supabase
    .from('team_plays')
    .select('play_id')
    .eq('team_id', teamId);
  const have = new Set((existing ?? []).map((r) => r.play_id as string));

  let q = supabase
    .from('plays')
    .select('id, name, play, updated_at')
    .eq('club_id', clubId)
    .eq('status', 'published')
    .is('archived_at', null);

  if (search.trim().length > 0) {
    const escaped = search.trim().replace(/[%_,]/g, (m) => `\\${m}`);
    q = q.ilike('name', `%${escaped}%`);
  }
  q = q.order('updated_at', { ascending: false }).limit(ADDABLE_PLAYS_LIMIT);

  const { data } = await q;
  return (data ?? [])
    .filter((p) => !have.has(p.id as string))
    .map((p) => {
      const parsed = parsePlay(p.play);
      return {
        id: p.id as string,
        name: (p.name as string | null) ?? null,
        frame_count: parsed.success ? parsed.data.frames.length : 0,
        updated_at: p.updated_at as string,
      };
    });
}

// ── Playbook del jugador/familia (F13.6, read-only) ───────────────────────────
// O2-5 D2 — tipos y fetch extraídos a core (wrapper de compatibilidad).
export type { PlaybookRow, TeamPlay } from '@misterfc/core';

/**
 * Jugadas del playbook del equipo COMPARTIDAS con la familia. O2-5 D2: el fetch vive
 * en core (`getTeamPlaybookFromClient`); misma firma y comportamiento.
 */
export async function loadTeamPlaybook(
  _clubId: string,
  teamId: string,
): Promise<import('@misterfc/core').PlaybookRow[]> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);
  return getTeamPlaybookFromClient(supabase, teamId);
}

/**
 * Una jugada para la vista READ-ONLY del jugador/familia. O2-5 D2: el fetch vive en
 * core (`getTeamPlayFromClient`); misma firma y comportamiento.
 */
export async function loadTeamPlay(
  clubId: string,
  id: string,
): Promise<import('@misterfc/core').TeamPlay | null> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);
  return getTeamPlayFromClient(supabase, clubId, id);
}

// ── Seña del equipo en «Editar jugada» (09-12-2026, decisión de Jose) ─────────
export type TeamPlaySignal = {
  teamId: string;
  teamName: string;
  signalId: PlaySignalId | null;
  /** ¿Es staff de ESTE equipo? (= quien puede cambiarla por la RLS de team_plays). */
  canManage: boolean;
};

/**
 * La seña que el equipo `teamId` usa para la jugada `playId`, cuando se entra en
 * «Editar jugada» desde el Playbook de ese equipo (`?equipo=`). Devuelve `null` —y
 * el editor no pinta seña— si el equipo no es del club activo o si la jugada no está
 * en su playbook: un `?equipo=` cualquiera no inventa una seña.
 */
export async function loadTeamPlaySignal(
  clubId: string,
  teamId: string,
  playId: string,
): Promise<TeamPlaySignal | null> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const { data: team } = await supabase
    .from('teams')
    .select('id, name, categories!inner(club_id)')
    .eq('id', teamId)
    .maybeSingle();
  if (!team) return null;
  if ((team.categories as unknown as { club_id: string }).club_id !== clubId) return null;

  const { data: tp } = await supabase
    .from('team_plays')
    .select('signal_id')
    .eq('team_id', teamId)
    .eq('play_id', playId)
    .maybeSingle();
  if (!tp) return null;

  const { data: isStaff } = await supabase.rpc('user_is_staff_of_team', { p_team_id: teamId });

  return {
    teamId,
    teamName: team.name,
    signalId: (tp.signal_id as PlaySignalId | null) ?? null,
    canManage: isStaff === true,
  };
}
