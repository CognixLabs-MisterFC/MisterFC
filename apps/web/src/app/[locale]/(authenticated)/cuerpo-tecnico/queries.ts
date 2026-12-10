/**
 * F2.11 — Queries del listado global del cuerpo técnico.
 *
 * Reusa exclusivamente las tablas existentes (`memberships`, `team_staff`,
 * `teams`, `categories`, `capabilities`, `events`, `profiles`). Cero modelo
 * nuevo.
 *
 * Permisos de lectura (visibilidad):
 *  - admin_club / coordinador → todos los staff activos del club.
 *  - entrenador_principal → solo staff cuyos teams comparten con los suyos.
 *    Los ayudantes ven aquí "los compañeros de banquillo".
 *  - entrenador_ayudante / jugador → la page redirige antes de llegar aquí.
 *
 * Permisos de escritura (mover staff entre equipos): admin_club / coordinador
 * solo. Verificado por la policy `team_staff_update_admin` / `_insert_admin`
 * de F2.6.
 */

import {
  ADMIN_ROLES,
  STAFF_ROLES,
  TEAM_STAFF_ROLES,
  type TeamStaffRole,
  createSupabaseServerClient,
  getCurrentUser,
  getMemberPlayerLinksFromClient,
  getStaffLoginEmailsFromClient,
  type LinkedPlayerRelation,
  type StaffLoginEmails,
  teamsInActiveSeason,
} from '@misterfc/core';
import * as Sentry from '@sentry/nextjs';
import { createCookieAdapter } from '@/lib/supabase-cookies';
import { getActiveSeasonLabel } from '@/lib/active-season';
import type { Role } from '../jugadores/queries';

export type StaffScope =
  | { kind: 'all' }
  | { kind: 'restricted'; teamIds: string[] }
  | { kind: 'none' };

export type CoachTeamAssignment = {
  team_staff_id: string;
  team_id: string;
  team_name: string;
  team_color: string;
  category_id: string;
  category_name: string;
  category_season: string;
  staff_role: TeamStaffRole;
  joined_at: string;
};

export type CoachRow = {
  membership_id: string;
  profile_id: string;
  full_name: string;
  avatar_url: string | null;
  /**
   * Rol de CLUB del miembro: cualquiera de `STAFF_ROLES`, o sea el club entero
   * menos los jugadores. Un rol alto (director/admin_club) o un coordinador
   * figuran aquí trabajen o no algún equipo. La UI lo trata como Role (no
   * editable para roles altos: la ficha oculta EditStaffRoleDialog).
   */
  club_role: Role;
  /** Vacío = miembro del club sin equipo asignado. No es un error: es su estado. */
  assignments: CoachTeamAssignment[];
  /** Contacto gestionado por el club (Bug 2 · 2c). NO es el email de login. */
  phone: string | null;
  contact_email: string | null;
  /**
   * EMAIL DE ENTRADA (auth.users), solo para la dirección del club (decisión de
   * Jose, 10-12-2026). `null` = no se ve o no se encontró: el porqué lo dice
   * `loginEmails` del resultado, no este campo.
   */
  login_email: string | null;
};

/**
 * Estado de la columna de email de entrada: `hidden` (este rol no la ve), `ok` o
 * `error` (la lectura falló; en pantalla NO se pinta como «sin email»).
 */
export type LoginEmailState = StaffLoginEmails['kind'];

/** Lee los emails de entrada (si el rol los ve) y los pega a cada fila. */
async function attachLoginEmails(
  supabase: ReturnType<typeof createSupabaseServerClient>,
  clubId: string,
  role: Role,
  coaches: CoachRow[]
): Promise<LoginEmailState> {
  const r = await getStaffLoginEmailsFromClient(supabase, clubId, role, (err) =>
    Sentry.captureException(err, { tags: { where: 'club_staff_login_emails' } })
  );
  if (r.kind === 'ok') {
    for (const c of coaches) c.login_email = r.byMembership.get(c.membership_id) ?? null;
  }
  return r.kind;
}

export type TeamOption = {
  id: string;
  name: string;
  color: string;
  category_id: string;
  category_name: string;
  season: string;
};

export type CategoryOption = {
  id: string;
  name: string;
};

export type CoachFilters = {
  search: string;
  staffRoles: TeamStaffRole[];
  teamIds: string[];
  categoryIds: string[];
};

export type CoachListResult = {
  coaches: CoachRow[];
  total: number;
  visibleTeams: TeamOption[];
  visibleCategories: CategoryOption[];
  /** El user puede mover staff entre equipos. */
  canManage: boolean;
  /**
   * E-final-2: equipos que el user COORDINA (team_staff staff_role='coordinador'),
   * o `null` si es admin/director (mover club-wide, sin acotar). Se usa para mostrar
   * el botón "mover" del coordinador SOLO en asignaciones cuyo equipo origen coordina.
   */
  coordinatedTeamIds: string[] | null;
  /** Columna de email de entrada: ver `LoginEmailState`. */
  loginEmails: LoginEmailState;
};

const WRITE_ROLES = ADMIN_ROLES;

/**
 * E-final-2 — Equipos que el user actual COORDINA (team_staff.staff_role =
 * 'coordinador', activo) en el club. Coincide con el gate RLS user_coordinates_team,
 * así que acota el "mover" a exactamente lo que la RLS de team_staff le permite.
 */
async function loadCoordinatedTeamIds(clubId: string): Promise<string[]> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);
  const user = await getCurrentUser(adapter);
  if (!user) return [];
  type Row = {
    team_id: string;
    memberships: { profile_id: string; club_id: string };
  };
  const { data } = await supabase
    .from('team_staff')
    .select('team_id, memberships!inner(profile_id, club_id)')
    .eq('staff_role', 'coordinador')
    .is('left_at', null);
  return (data ?? [])
    .map((r) => r as unknown as Row)
    .filter(
      (r) =>
        r.memberships.profile_id === user.id &&
        r.memberships.club_id === clubId
    )
    .map((r) => r.team_id);
}

/**
 * Determina el scope de visibilidad del user para listar cuerpo técnico.
 */
export async function resolveStaffScope(
  clubId: string,
  role: Role
): Promise<StaffScope> {
  // E-7a: el director es club-wide en TODO, exactamente como admin_club (director
  // = admin salvo invitar directores y docs legales). Se separa ARRIBA, antes de
  // la rama compartida, para no caer en el catch-all 'none' de abajo.
  if (role === 'admin_club' || role === 'director') return { kind: 'all' };
  // C-2a: el coordinador deja de ser club-wide y cae en 'restricted' (sus equipos
  // = unión de team_staff, cualquier staff_role). Reutiliza la misma query que el
  // principal. admin_club/director/ayudante NO cambian.
  if (role !== 'entrenador_principal' && role !== 'coordinador') {
    return { kind: 'none' };
  }

  // Principal/coordinador: ve a staff de SUS teams. Resolvemos sus teams activos.
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);
  const user = await getCurrentUser(adapter);
  if (!user) return { kind: 'none' };

  type Row = {
    team_id: string;
    memberships: { profile_id: string; club_id: string };
  };
  const { data } = await supabase
    .from('team_staff')
    .select('team_id, memberships!inner(profile_id, club_id)')
    .is('left_at', null);

  const teamIds = (data ?? [])
    .map((r) => r as unknown as Row)
    .filter(
      (r) =>
        r.memberships.profile_id === user.id &&
        r.memberships.club_id === clubId
    )
    .map((r) => r.team_id);

  return { kind: 'restricted', teamIds };
}

async function loadVisibleTeams(
  clubId: string,
  scope: StaffScope
): Promise<TeamOption[]> {
  if (scope.kind === 'none') return [];

  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const { data } = await supabase
    .from('teams')
    .select(
      'id, name, color, season, category_id, categories!inner(name, club_id)'
    )
    .order('name');

  type Row = {
    id: string;
    name: string;
    color: string;
    season: string;
    category_id: string;
    categories: { name: string; club_id: string };
  };

  const all = (data ?? [])
    .map((r) => r as unknown as Row)
    .filter((r) => r.categories.club_id === clubId)
    .map((r) => ({
      id: r.id,
      name: r.name,
      color: r.color,
      category_id: r.category_id,
      category_name: r.categories.name,
      season: r.season,
    }));

  // Bug-1: mover staff es operativo → solo equipos de la temporada activa
  // (evita los duplicados por nombre que dejó el rollover).
  const activeSeason = await getActiveSeasonLabel(supabase, clubId);
  const scoped = teamsInActiveSeason(all, activeSeason);

  if (scope.kind === 'restricted') {
    const allowed = new Set(scope.teamIds);
    return scoped.filter((t) => allowed.has(t.id));
  }
  return scoped;
}

async function loadVisibleCategories(
  clubId: string,
  visibleTeams: TeamOption[],
  scope: StaffScope
): Promise<CategoryOption[]> {
  if (scope.kind === 'restricted') {
    // Solo categorías de los teams visibles.
    const map = new Map<string, CategoryOption>();
    for (const t of visibleTeams) {
      if (!map.has(t.category_id)) {
        map.set(t.category_id, {
          id: t.category_id,
          name: t.category_name,
        });
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  // Rework A (A4) — la categoría es plantilla permanente sin temporada; el filtro
  // de categoría del cuerpo técnico ya no la muestra/ordena por season.
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);
  const { data } = await supabase
    .from('categories')
    .select('id, name')
    .eq('club_id', clubId)
    .order('name');
  return (data ?? []).map((c) => ({
    id: c.id as string,
    name: c.name as string,
  }));
}

/**
 * Carga la lista global del cuerpo técnico del club, agrupada por coach.
 * Sin paginación en Ola 1 (un club piloto típico tiene < 20 entrenadores).
 */
export async function loadCoachList(
  clubId: string,
  role: Role,
  filters: CoachFilters
): Promise<CoachListResult> {
  const scope = await resolveStaffScope(clubId, role);
  const coordinatedTeamIds =
    role === 'coordinador' ? await loadCoordinatedTeamIds(clubId) : null;
  if (scope.kind === 'none') {
    return {
      coaches: [],
      total: 0,
      visibleTeams: [],
      visibleCategories: [],
      canManage: false,
      coordinatedTeamIds,
      loginEmails: 'hidden',
    };
  }

  const visibleTeams = await loadVisibleTeams(clubId, scope);
  const visibleCategories = await loadVisibleCategories(
    clubId,
    visibleTeams,
    scope
  );
  const canManage = WRITE_ROLES.includes(role);

  if (scope.kind === 'restricted' && visibleTeams.length === 0) {
    return {
      coaches: [],
      total: 0,
      visibleTeams,
      visibleCategories,
      canManage,
      coordinatedTeamIds,
      loginEmails: 'hidden',
    };
  }

  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const visibleTeamIds = visibleTeams.map((t) => t.id);

  let staffQ = supabase
    .from('team_staff')
    .select(
      `id, staff_role, joined_at, team_id, membership_id,
       teams!inner(id, name, color, category_id, season, categories!inner(id, name, club_id)),
       memberships!inner(id, role, club_id, profile_id, phone, contact_email, profiles!inner(id, full_name, avatar_url))`
    )
    .is('left_at', null);

  if (scope.kind === 'restricted' && visibleTeamIds.length > 0) {
    staffQ = staffQ.in('team_id', visibleTeamIds);
  }

  const { data: rawStaff } = await staffQ;

  type StaffJoin = {
    id: string;
    staff_role: TeamStaffRole;
    joined_at: string;
    team_id: string;
    membership_id: string;
    teams: {
      id: string;
      name: string;
      color: string;
      category_id: string;
      season: string;
      categories: {
        id: string;
        name: string;
        club_id: string;
      };
    };
    memberships: {
      id: string;
      role: string;
      club_id: string;
      profile_id: string;
      phone: string | null;
      contact_email: string | null;
      profiles: {
        id: string;
        full_name: string | null;
        avatar_url: string | null;
      };
    };
  };

  // Filtra por club y por rol de club. S1b (director-entrenador): aquí figura
  // cualquier miembro con team_staff ACTIVO (la query ya es `.is('left_at', null)`),
  // director/admin_club/coordinador incluidos — el listado es "quién trabaja cada
  // equipo", no "quién tiene rol de entrenador". Lo único que NO entra es el
  // `jugador`: esta pantalla es cuerpo técnico, y una familia no lo es aunque
  // alguien le hubiera abierto una fila de staff por error. La baja cierra el
  // team_staff (mig 20261053000000), así que un miembro dado de baja no aparece.
  const rows = (rawStaff ?? [])
    .map((r) => r as unknown as StaffJoin)
    .filter(
      (r) =>
        r.memberships.club_id === clubId &&
        r.teams.categories.club_id === clubId &&
        STAFF_ROLES.includes(r.memberships.role as Role)
    );

  // Agrupa por membership_id → CoachRow.
  const byMembership = new Map<string, CoachRow>();
  for (const r of rows) {
    const existing = byMembership.get(r.membership_id);
    const assignment: CoachTeamAssignment = {
      team_staff_id: r.id,
      team_id: r.team_id,
      team_name: r.teams.name,
      team_color: r.teams.color,
      category_id: r.teams.categories.id,
      category_name: r.teams.categories.name,
      category_season: r.teams.season,
      staff_role: r.staff_role,
      joined_at: r.joined_at,
    };
    if (existing) {
      existing.assignments.push(assignment);
    } else {
      byMembership.set(r.membership_id, {
        membership_id: r.membership_id,
        profile_id: r.memberships.profile_id,
        full_name: r.memberships.profiles.full_name ?? '—',
        avatar_url: r.memberships.profiles.avatar_url ?? null,
        club_role: r.memberships.role as Role,
        assignments: [assignment],
        phone: (r.memberships.phone as string | null) ?? null,
        contact_email: (r.memberships.contact_email as string | null) ?? null,
        login_email: null,
      });
    }
  }

  // SIN EQUIPO TAMBIÉN CUENTA. Hasta aquí la lista salía entera de `team_staff`,
  // así que quien no entrenaba ningún equipo no aparecía en NINGUNA pantalla: ni
  // en esta lista ni, por tanto, en su ficha. Un director o un admin recién
  // llegado era invisible. Ahora se suman las membresías del club que no tienen
  // asignación activa.
  //
  // Solo con scope 'all' (admin_club/director). Un principal o un coordinador ven
  // "el staff de MIS equipos", y alguien sin equipo no está en ninguno de los
  // suyos: darles el censo del club entero sería ensanchar su visibilidad, que es
  // otra decisión y no esta.
  if (scope.kind === 'all') {
    type MemberRow = {
      id: string;
      role: string;
      club_id: string;
      profile_id: string;
      phone: string | null;
      contact_email: string | null;
      profiles: {
        id: string;
        full_name: string | null;
        avatar_url: string | null;
      };
    };

    const { data: rawMembers } = await supabase
      .from('memberships')
      .select(
        `id, role, club_id, profile_id, phone, contact_email,
         profiles!inner(id, full_name, avatar_url)`
      )
      .eq('club_id', clubId)
      .is('left_at', null);

    for (const raw of rawMembers ?? []) {
      const m = raw as unknown as MemberRow;
      if (m.club_id !== clubId) continue;
      if (!STAFF_ROLES.includes(m.role as Role)) continue;
      if (byMembership.has(m.id)) continue;
      byMembership.set(m.id, {
        membership_id: m.id,
        profile_id: m.profile_id,
        full_name: m.profiles.full_name ?? '—',
        avatar_url: m.profiles.avatar_url ?? null,
        club_role: m.role as Role,
        assignments: [],
        phone: m.phone ?? null,
        contact_email: m.contact_email ?? null,
        login_email: null,
      });
    }
  }

  let coaches = [...byMembership.values()];

  // Aplica filtros en memoria. El conjunto es pequeño (< 50 entrenadores
  // típicos por club). Postpone BD-side filtering a F2.11 extension si
  // un club mayor lo exige.
  const term = filters.search.trim().toLowerCase();
  if (term.length > 0) {
    coaches = coaches.filter((c) => c.full_name.toLowerCase().includes(term));
  }

  if (filters.staffRoles.length > 0) {
    const set = new Set<TeamStaffRole>(filters.staffRoles);
    coaches = coaches.filter((c) =>
      c.assignments.some((a) => set.has(a.staff_role))
    );
  }

  if (filters.teamIds.length > 0) {
    const set = new Set(filters.teamIds);
    coaches = coaches.filter((c) =>
      c.assignments.some((a) => set.has(a.team_id))
    );
  }

  if (filters.categoryIds.length > 0) {
    const set = new Set(filters.categoryIds);
    coaches = coaches.filter((c) =>
      c.assignments.some((a) => set.has(a.category_id))
    );
  }

  // Orden estable por apellido/nombre.
  coaches.sort((a, b) =>
    a.full_name.localeCompare(b.full_name, 'es', { sensitivity: 'base' })
  );

  // Ordena assignments por joined_at descendente.
  for (const c of coaches) {
    c.assignments.sort((a, b) => b.joined_at.localeCompare(a.joined_at));
  }

  const loginEmails = await attachLoginEmails(supabase, clubId, role, coaches);

  return {
    coaches,
    total: coaches.length,
    visibleTeams,
    visibleCategories,
    canManage,
    coordinatedTeamIds,
    loginEmails,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Ficha individual del coach
// ─────────────────────────────────────────────────────────────────────────────

export type CoachStaffHistoryRow = {
  team_staff_id: string;
  team_id: string;
  team_name: string;
  team_color: string;
  category_name: string;
  category_season: string;
  staff_role: TeamStaffRole;
  joined_at: string;
  left_at: string | null;
};

export type CoachDetail = {
  coach: CoachRow;
  history: CoachStaffHistoryRow[];
  /** Teams del club a los que se puede mover (target del dialog). */
  movableTargets: TeamOption[];
  canManage: boolean;
  /**
   * E-final-2: equipos que el user COORDINA (o `null` si admin/director = mover
   * club-wide). Acota el botón "mover" del coordinador a asignaciones cuyo equipo
   * origen coordina, y el destino del movimiento a esos mismos equipos.
   */
  coordinatedTeamIds: string[] | null;
  /** Columna de email de entrada: ver `LoginEmailState`. */
  loginEmails: LoginEmailState;
};

/**
 * Carga la ficha de un coach por membership_id. Devuelve null si no es
 * visible para el user o no pertenece al club activo.
 */
export async function loadCoachDetail(
  clubId: string,
  role: Role,
  membershipId: string
): Promise<CoachDetail | null> {
  const scope = await resolveStaffScope(clubId, role);
  if (scope.kind === 'none') return null;

  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const { data: m } = await supabase
    .from('memberships')
    .select(
      `id, role, club_id, profile_id, phone, contact_email, profiles!inner(id, full_name, avatar_url)`
    )
    .eq('id', membershipId)
    .maybeSingle();

  if (!m) return null;
  if ((m.club_id as string) !== clubId) return null;
  // El gate de rol se aplica ABAJO (tras cargar el histórico): un COACH_ROLE llega
  // siempre; un rol alto/coordinador (S1b director-entrenador) solo si tiene team_staff
  // ACTIVO — la ficha es alcanzable "porque trabaja un equipo", no por rol.

  type ProfileShape = {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  };
  const profile = m.profiles as unknown as ProfileShape;

  // Histórico completo de team_staff para esta membership.
  type HistRow = {
    id: string;
    staff_role: TeamStaffRole;
    joined_at: string;
    left_at: string | null;
    team_id: string;
    teams: {
      id: string;
      name: string;
      color: string;
      season: string;
      categories: { name: string };
    };
  };

  const { data: rawHist } = await supabase
    .from('team_staff')
    .select(
      `id, staff_role, joined_at, left_at, team_id,
       teams!inner(id, name, color, season, categories!inner(name))`
    )
    .eq('membership_id', membershipId)
    .order('joined_at', { ascending: false });

  const hist = (rawHist ?? []).map((r) => r as unknown as HistRow);
  const history: CoachStaffHistoryRow[] = hist.map((r) => ({
    team_staff_id: r.id,
    team_id: r.team_id,
    team_name: r.teams.name,
    team_color: r.teams.color,
    category_name: r.teams.categories.name,
    category_season: r.teams.season,
    staff_role: r.staff_role,
    joined_at: r.joined_at,
    left_at: r.left_at,
  }));

  const active = hist.filter((r) => r.left_at == null);

  // Gate de rol: cuerpo técnico es el club entero MENOS los jugadores.
  //
  // Antes esto decía que un COACH_ROLE tenía ficha siempre y que un rol alto o un
  // coordinador solo si trabajaba algún equipo. Eso dejaba sin ficha —404— a un
  // director o a un admin sin asignación, que es justo a quien hay que poder abrir
  // para darle una. La ficha es de la PERSONA, no de su trabajo en un equipo.
  if (!STAFF_ROLES.includes(m.role as Role)) return null;

  // Si el scope es restricted (principal), exigimos al menos un team en
  // común para mostrar la ficha.
  if (scope.kind === 'restricted') {
    const overlap = active.some((a) => scope.teamIds.includes(a.team_id));
    if (!overlap) return null;
  }

  const assignments: CoachTeamAssignment[] = active.map((a) => ({
    team_staff_id: a.id,
    team_id: a.team_id,
    team_name: a.teams.name,
    team_color: a.teams.color,
    category_id: '', // no se usa en la ficha
    category_name: a.teams.categories.name,
    category_season: a.teams.season,
    staff_role: a.staff_role,
    joined_at: a.joined_at,
  }));

  const coach: CoachRow = {
    membership_id: m.id as string,
    profile_id: m.profile_id as string,
    full_name: profile.full_name ?? '—',
    avatar_url: profile.avatar_url ?? null,
    club_role: m.role as Role,
    assignments,
    phone: (m.phone as string | null) ?? null,
    contact_email: (m.contact_email as string | null) ?? null,
    login_email: null,
  };

  // C-2c — Equipos ofrecidos en "Agregar rol": el coordinador solo puede asignar
  // staff en SUS equipos (scope restricted de resolveStaffScope = unión de team_staff).
  // admin_club sigue viendo todos ({kind:'all'}). El director no llega aquí (scope
  // 'none' → return null arriba, bug E-7 pre-existente, no se toca).
  const movableTargets = await loadVisibleTeams(
    clubId,
    role === 'coordinador' ? scope : { kind: 'all' }
  );
  const canManage = WRITE_ROLES.includes(role);
  // E-final-2: equipos que el coordinador COORDINA (RLS user_coordinates_team) para
  // acotar el botón/destino del movimiento. null = admin/director (mover club-wide).
  const coordinatedTeamIds =
    role === 'coordinador' ? await loadCoordinatedTeamIds(clubId) : null;

  const loginEmails = await attachLoginEmails(supabase, clubId, role, [coach]);

  return {
    coach,
    history,
    movableTargets,
    canManage,
    coordinatedTeamIds,
    loginEmails,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Jugadores vinculados a un miembro (BUG 3 · B-1)
// ─────────────────────────────────────────────────────────────────────────────

export type LinkedPlayerRow = {
  link_id: string;
  player_id: string;
  full_name: string;
  /** Los tres del CHECK de la columna, no `string`: core los acota (W-5). */
  relation: LinkedPlayerRelation;
};

export type PlayerLinkOption = { id: string; full_name: string };

export type MemberPlayerLinks = {
  /** Lo que ya está vinculado a esta persona. */
  linked: LinkedPlayerRow[];
  /** Jugadores del club a los que todavía se la puede vincular. */
  candidates: PlayerLinkOption[];
};

/**
 * Hijos (o tutelados) de un miembro del club, y a quién más se le puede vincular.
 *
 * W-5 — la regla (excluir a los ya vinculados, a los suprimidos por RGPD y a las
 * bajas del club, y ordenar en español) vive ahora en core
 * `getMemberPlayerLinksFromClient`, porque la ficha nativa pide lo mismo. Aquí solo
 * queda traducir a la forma snake_case que ya usan esta página y su diálogo.
 *
 * Lo que devuelve depende de quién pregunta, y lo decide la RLS
 * `player_accounts_select_self_or_staff`: un COORDINADOR solo ve los vínculos de los
 * jugadores de los equipos que coordina, así que en esta página —que él alcanza,
 * MANAGER_ROLES— la lista `linked` le viene recortada sin avisar. No lo introduce
 * W-5; queda escrito porque hasta ahora no lo estaba en ningún sitio.
 */
export async function loadMemberPlayerLinks(
  clubId: string,
  profileId: string
): Promise<MemberPlayerLinks> {
  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const { linked, candidates } = await getMemberPlayerLinksFromClient(supabase, {
    clubId,
    profileId,
  });

  return {
    linked: linked.map((l) => ({
      link_id: l.linkId,
      player_id: l.playerId,
      full_name: l.fullName,
      relation: l.relation,
    })),
    candidates: candidates.map((c) => ({ id: c.playerId, full_name: c.fullName })),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Reusables
// ─────────────────────────────────────────────────────────────────────────────

export { TEAM_STAFF_ROLES };
export type { TeamStaffRole };
