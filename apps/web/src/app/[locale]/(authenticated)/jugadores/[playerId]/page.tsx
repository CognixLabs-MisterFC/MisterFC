import { notFound, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { ArrowLeft, Download, ClipboardList, CalendarCheck, Timer } from 'lucide-react';
import {
  createSupabaseServerClient,
  MANAGER_ROLES,
  sumMatchStats,
  splitMatchStatsByType,
  derivedRatios,
  attendanceBreakdown,
  ratingTimeline,
  type MatchStatRow,
  type MatchStatRowTyped,
  type MatchStatsByType,
  type AttendanceRow,
  type RatingTimelinePoint,
  hasLinkedFamily,
  isTutorAccount,
  getPlayerContactFromClient,
  playerInviteKind,
  canLinkPlayers,
} from '@misterfc/core';
import { createCookieAdapter } from '@/lib/supabase-cookies';
import { loadPlayerCareer } from '@/lib/player-career';
import { loadPlayerBadges } from '@/lib/player-badges';
import { loadShellContext } from '@/lib/auth-shell';
import { Link } from '@/i18n/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AssignTeamDialog } from '../_components/assign-team-dialog';
import { InviteTutorDialog } from './invite-tutor-dialog';
import { NoAppBadge } from '@/components/no-app-badge';
import { CancelInvitationButton } from '../../invitations/cancel-invitation-button';
import { SendMessageButton } from './send-message-button';
import { userCanMessageInClub } from '@/lib/messaging-permissions';
import { PlayerForm } from './player-form';
import { PlayerPhotoUploader } from './player-photo-uploader';
import {
  PlayerNotesSection,
  type PlayerNoteItem,
} from './player-notes-section';
import { PlayerSeasonStats } from './player-season-stats';
import { PlayerBadges } from './player-badges';
import { PlayerDetailTabs, type PlayerTabKey } from './player-detail-tabs';

type Props = {
  params: Promise<{ locale: string; playerId: string }>;
  searchParams: Promise<{ season?: string; tab?: string }>;
};

const PLAYER_TABS: ReadonlyArray<PlayerTabKey> = ['info', 'stats', 'history'];

const ROLES_THAT_CAN_MANAGE = MANAGER_ROLES;

const PLAYER_PHOTO_TTL_SECONDS = 600; // 10 min

// F14-4 — fila de info médica en SOLO LECTURA (vista staff).
function MedicalReadonlyRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className="whitespace-pre-wrap text-foreground">{value?.trim() ? value : '—'}</span>
    </div>
  );
}

export default async function PlayerDetailPage({ params, searchParams }: Props) {
  const { locale, playerId } = await params;
  const { season: seasonParam, tab: tabParam } = await searchParams;
  setRequestLocale(locale);

  const activeTab: PlayerTabKey = PLAYER_TABS.includes(tabParam as PlayerTabKey)
    ? (tabParam as PlayerTabKey)
    : 'info';

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  const adapter = await createCookieAdapter();
  const supabase = createSupabaseServerClient(adapter);

  const { data: player } = await supabase
    .from('players')
    .select(
      'id, club_id, first_name, last_name, date_of_birth, dorsal, position_main, positions_secondary, foot, height_cm, weight_kg, origin, photo_url, erased_at'
    )
    .eq('id', playerId)
    .maybeSingle();

  // F14-7 — la ficha de un jugador SUPRIMIDO (derecho al olvido) es INACCESIBLE
  // para todos (guard server-side, no solo UI): 404, sin render enmascarado.
  if (!player || player.club_id !== ctx.activeClub.club.id || player.erased_at) notFound();

  const t = await getTranslations('jugadores');
  const tBadges = await getTranslations('badges');

  const canManage = ROLES_THAT_CAN_MANAGE.includes(ctx.activeClub.role);
  // canMessage considera además team_staff.staff_role (un ayudante club que
  // es principal via team_staff debe poder mensajear). Patrón calcado de
  // PR #24 (4f3bf39) para canManage de convocatorias.
  const canMessage = await userCanMessageInClub(supabase, ctx);

  // F14-3b — la FOTO la gestiona la familia: el tutor vinculado o el propio
  // jugador. El staff la ve pero no los controles. Casi siempre false en esta
  // vista (staff), true solo si además está vinculado al jugador.
  //
  // MN-6 — `user_manages_player` y no `user_is_tutor_of_player`: la foto es
  // superficie COMPARTIDA, y es lo que exige `set_player_photo`. Con el helper
  // viejo, un jugador vinculado a su propia ficha veía los controles ocultos
  // aunque el SQL se los permitiera.
  const { data: isTutorOfPlayer } = await supabase.rpc(
    'user_manages_player',
    { p_player_id: player.id }
  );

  // F14-4/F14-6 — Info médica: SOLO LECTURA para staff, y por la ÚNICA puerta
  // `get_player_medical` (player_medical está cerrada al cliente). La RPC valida
  // acceso (equipo del niño / promoción / dirección / tutor) + consentimiento, y
  // AUDITA la lectura (medical.read) cuando hay datos y el lector no es tutor. Si
  // no hay acceso lanza forbidden (lo tratamos como "sin médica"). ip/user_agent
  // se pasan server-side para el registro de auditoría.
  const hdrs = await headers();
  const fwd = hdrs.get('x-forwarded-for');
  const auditIp = fwd ? (fwd.split(',')[0]?.trim() ?? null) : null;
  const auditUa = hdrs.get('user-agent');
  const { data: medicalRows } = await supabase.rpc('get_player_medical', {
    p_player_id: player.id,
    p_ip: auditIp ?? undefined,
    p_user_agent: auditUa ?? undefined,
  });
  const medical = medicalRows?.[0] ?? null;

  // Teléfonos + correo de los tutores. Ni `players.phone` ni `profiles.phone` se
  // pueden seleccionar (migración 20261057000000: SELECT revocado y reconcedido
  // columna a columna) y el correo vive en `auth.users`, fuera de PostgREST: la
  // única puerta son las RPC, que además AUDITAN la lectura (contact.read) cuando
  // quien mira no es tutor del jugador. Mismo ip/user-agent que la médica.
  const contact = await getPlayerContactFromClient(supabase, player.id, {
    ip: auditIp,
    userAgent: auditUa,
  });
  const tutorContact = new Map(
    contact.ok ? contact.tutors.map((c) => [c.tutorProfileId, c]) : [],
  );

  // F7 mejora — Notas por jugador (solo cuerpo técnico). El helper SQL es la
  // autoridad (cuerpo técnico del jugador + admin/coord; NO familia).
  const { data: canSeeNotes } = await supabase.rpc(
    'user_can_access_player_notes',
    { p_player_id: player.id },
  );
  let playerNotes: PlayerNoteItem[] = [];
  if (canSeeNotes) {
    const { data: noteRows } = await supabase
      .from('player_notes')
      .select(
        'id, note, created_at, profiles!player_notes_author_profile_id_fkey(full_name)',
      )
      .eq('player_id', player.id)
      .order('created_at', { ascending: false });
    type NoteShape = {
      id: string;
      note: string;
      created_at: string;
      profiles: { full_name: string | null } | null;
    };
    playerNotes = (noteRows ?? []).map((r) => {
      const n = r as unknown as NoteShape;
      return {
        id: n.id,
        note: n.note,
        createdAt: n.created_at,
        authorName: n.profiles?.full_name ?? null,
      };
    });
  }

  // Signed URL para la foto actual (server side, TTL corto)
  let photoSignedUrl: string | null = null;
  if (player.photo_url) {
    const { data } = await supabase.storage
      .from('player-photos')
      .createSignedUrl(player.photo_url, PLAYER_PHOTO_TTL_SECONDS);
    photoSignedUrl = data?.signedUrl ?? null;
  }

  // Trayectoria (F2.5). Rework A (A3): la temporada se lee ya de teams.season
  // (también en el display de la pestaña Trayectoria); de la categoría solo
  // queda el nombre.
  const { data: history } = await supabase
    .from('team_members')
    .select(
      'id, team_id, joined_at, left_at, dorsal_in_team, position_in_team, teams!inner(name, season, categories!inner(name))'
    )
    .eq('player_id', player.id)
    .order('joined_at', { ascending: false });

  // F9.1 — Stats agregadas por temporada (vista staff). Las temporadas del selector
  // salen de la trayectoria (Rework A: team.season); la temporada por defecto es la
  // del equipo activo (o la más reciente). La RLS de match_player_stats recorta.
  type HistTeam = {
    name: string;
    season: string;
    categories: { name: string };
  } | null;
  const seasonsSet = new Set<string>();
  let activeSeasonFromHistory: string | null = null;
  for (const h of history ?? []) {
    const tm = (h.teams ?? null) as HistTeam;
    const s = tm?.season;
    if (s) {
      seasonsSet.add(s);
      if (h.left_at === null) activeSeasonFromHistory = s;
    }
  }
  const seasons = Array.from(seasonsSet).sort((a, b) => b.localeCompare(a));
  const activeSeason =
    (seasonParam && seasons.includes(seasonParam) ? seasonParam : null) ??
    activeSeasonFromHistory ??
    seasons[0] ??
    null;

  let aggregatedStats = sumMatchStats([]);
  // F9B-3 — desglose por tipo (Amistoso/Torneo/Oficial/Total) del modo Temporada,
  // reutilizando el MISMO helper de clasificación que el informe
  // (splitMatchStatsByType, F9B-1). NO se crea un cálculo nuevo: solo se añade el
  // join events!inner(type, tournament_id) a la query del perfil. El Total del
  // desglose (oficial+amistoso+torneo) alimenta también los totales/ratios.
  let matchStatsByType: MatchStatsByType = splitMatchStatsByType([]);
  if (activeSeason) {
    // Acotar por temporada vía team.season (Rework A: la temporada vive en el
    // equipo; match_player_stats.team_id es el del partido; el embed !inner filtra
    // las filas por esa temporada).
    const { data: statRows } = await supabase
      .from('match_player_stats')
      .select(
        'started, minutes_played, goals, assists, yellow_cards, red_cards, shots, fouls_committed, fouls_received, penalties_scored, penalties_missed, events!inner(type, tournament_id), teams!inner(season)'
      )
      .eq('player_id', player.id)
      .eq('teams.season', activeSeason);
    type StatRowRaw = MatchStatRow & {
      events: { type: string; tournament_id: string | null };
    };
    const typedRows: MatchStatRowTyped[] = (
      (statRows ?? []) as unknown as StatRowRaw[]
    ).map((r) => ({
      ...r,
      eventType: r.events?.type ?? '',
      tournamentId: r.events?.tournament_id ?? null,
    }));
    matchStatsByType = splitMatchStatsByType(typedRows);
    aggregatedStats = matchStatsByType.total;
  }

  // F9.2 — Ratios derivados (puro, sobre los agregados) + desglose de asistencia
  // a entrenos de la temporada (query directa; bucket de ADR-0007 en core). La
  // RLS de training_attendance ya recorta la lectura.
  const ratios = derivedRatios(aggregatedStats);
  let attendance = attendanceBreakdown([]);
  if (activeSeason) {
    const { data: attRows } = await supabase
      .from('training_attendance')
      .select('code, events!inner(type, teams!inner(season))')
      .eq('player_id', player.id)
      .eq('events.type', 'training')
      // F14F-1b — el % de asistencia excluye entrenos cancelados.
      .is('events.cancelled_at', null)
      .eq('events.teams.season', activeSeason);
    attendance = attendanceBreakdown(
      (attRows ?? []) as unknown as AttendanceRow[]
    );
  }

  // F9.3 — Evolución de la valoración: los partidos de la temporada (X = fecha),
  // con la nota individual (evaluations) y, como contexto, la colectiva
  // (team_evaluations) de esos mismos eventos. Sin nota → hueco (null), no 0.
  let evolution: RatingTimelinePoint[] = [];
  if (activeSeason) {
    const { data: matchRows } = await supabase
      .from('match_player_stats')
      .select(
        'event_id, events!inner(starts_at, opponent_name, title), teams!inner(season)'
      )
      .eq('player_id', player.id)
      .eq('teams.season', activeSeason);
    type MatchRow = {
      event_id: string;
      events: { starts_at: string; opponent_name: string | null; title: string };
    };
    const matches = (matchRows ?? []) as unknown as MatchRow[];
    if (matches.length > 0) {
      const eventIds = matches.map((m) => m.event_id);
      const [{ data: evalRows }, { data: teamRows }] = await Promise.all([
        supabase
          .from('evaluations')
          .select('event_id, rating')
          .eq('player_id', player.id)
          .in('event_id', eventIds),
        supabase
          .from('team_evaluations')
          .select('event_id, rating')
          .in('event_id', eventIds),
      ]);
      const ind = new Map<string, number | null>();
      for (const r of (evalRows ?? []) as Array<{
        event_id: string;
        rating: number | null;
      }>)
        ind.set(r.event_id, r.rating);
      const team = new Map<string, number | null>();
      for (const r of (teamRows ?? []) as Array<{
        event_id: string;
        rating: number | null;
      }>)
        team.set(r.event_id, r.rating);
      evolution = ratingTimeline(
        matches.map((m) => ({
          eventId: m.event_id,
          startsAt: m.events.starts_at,
          label: m.events.opponent_name ?? m.events.title,
          rating: ind.get(m.event_id) ?? null,
          teamRating: team.get(m.event_id) ?? null,
        }))
      );
    }
  }

  // F9.4 (9.B-2) — Carrera multi-temporada: una query con TODAS las filas del
  // jugador + el rating por temporada; el agrupado lo hace core. Alimenta el
  // toggle "Carrera" de PlayerSeasonStats.
  const career = await loadPlayerCareer(supabase, player.id);

  // F9.6 (9.B-5) — Badges (logros) derivadas al vuelo. showRating se computa en
  // el helper desde club_settings; multi-equipo → unión por equipo (D2).
  const badges = await loadPlayerBadges(supabase, {
    playerId: player.id,
    clubId: player.club_id,
    careerMatches: career.totals.stats.matches,
  });

  // Familia: cuentas vinculadas + invitaciones pendientes (F2.4)
  const { data: linkedAccounts } = await supabase
    .from('player_accounts')
    .select('id, profile_id, relation, profiles!inner(full_name)')
    .eq('player_id', player.id);

  // `role` va en el select porque sin él no se distingue al SEGUIDOR
  // (role='spectator', sin relación) de una invitación de otra forma: se
  // clasifica por rol Y relación, nunca por descarte. Ver playerInviteKind.
  const { data: pendingInvites } = await supabase
    .from('invitations')
    .select('id, email, role, player_relation, expires_at')
    .eq('player_id', player.id)
    .is('accepted_at', null)
    .gt('expires_at', new Date().toISOString());

  // Equipos del club para el dialog de asignación
  const { data: teamRows } = await supabase
    .from('teams')
    .select('id, name, category_id, categories!inner(club_id)')
    .eq('categories.club_id', player.club_id);
  const teamsForDialog = (teamRows ?? []).map((t) => ({
    id: t.id as string,
    name: t.name as string,
  }));

  const hasActiveAssignment = (history ?? []).some((h) => h.left_at === null);
  // Equipos en los que está ahora: enlazan a sus cuadrículas de asistencia y minutos.
  const currentTeams = (history ?? [])
    .filter((h) => h.left_at === null)
    .map((h) => ({ id: h.team_id, name: (h.teams as { name: string } | null)?.name ?? '' }));
  const tGrids = await getTranslations('team_grids');
  const fullName = `${player.first_name} ${player.last_name}`;

  // Marcador "Sin app": sale de las cuentas ya cargadas (sin query extra). Las
  // invitaciones pendientes se siguen leyendo, pero para la SECCIÓN de familia de
  // más abajo; el marcador ya no las mira (un solo marcador para todos los roles).
  const noApp = !hasLinkedFamily(linkedAccounts);

  // La lista de FAMILIA pinta solo a los TUTORES. La cuenta propia del menor
  // (relation='self', serie MN) es una fila más de player_accounts y salía aquí
  // como un tutor cualquiera —con el correo del padre dentro, porque la cuenta
  // del hijo nace con él—. Decisión de Jose: se oculta.
  //
  // Se filtra AQUÍ y no en el select de arriba a propósito: `hasLinkedFamily`
  // cuenta las filas para el marcador «Sin app», y un menor con cuenta propia y
  // sin tutores vinculados SÍ tiene la app. Filtrar la consulta lo marcaría al
  // revés.
  //
  // Quien lo veía era el CUERPO TÉCNICO: a un tutor la RLS
  // (`player_accounts_select_self_or_staff`) ya le oculta la fila 'self' de su
  // hijo — solo ve la suya.
  const tutorAccounts = (linkedAccounts ?? []).filter(isTutorAccount);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/jugadores">
            <ArrowLeft className="size-4" aria-hidden />
            <span>{t('back_to_list')}</span>
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
        <PlayerPhotoUploader
          playerId={player.id}
          initialPath={player.photo_url}
          initialSignedUrl={photoSignedUrl}
          fallback={fullName.slice(0, 2).toUpperCase()}
          canManage={isTutorOfPlayer ?? false}
          labels={{
            change: t('photo.change'),
            remove: t('photo.remove'),
            hint: t('photo.hint'),
            errors: {
              mime: t('photo.errors.mime'),
              too_large: t('photo.errors.too_large'),
              empty: t('photo.errors.empty'),
              upload_failed: t('photo.errors.upload_failed'),
              remove_failed: t('photo.errors.remove_failed'),
            },
          }}
        />
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight">{fullName}</h1>
          {noApp && (
            <NoAppBadge label={t('no_app.label')} hint={t('no_app.hint')} />
          )}
          {player.dorsal != null && (
            <p className="text-sm text-muted-foreground">
              {t('field.dorsal')} #{player.dorsal}
            </p>
          )}
          {canMessage && (
            <div className="mt-1">
              <SendMessageButton locale={locale} playerId={player.id} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {/* F13.10b — Informes de desarrollo (staff incl. ayudante, D13). */}
          {(canManage || ctx.activeClub.role === 'entrenador_ayudante') && (
            <Button asChild variant="outline" size="sm" className="gap-2">
              <Link href={`/jugadores/${player.id}/informes`}>
                <ClipboardList className="size-4" aria-hidden />
                <span>{t('development_reports')}</span>
              </Link>
            </Button>
          )}
          {/* Cuadrículas del equipo actual; con más de un equipo, cada botón lo nombra. */}
          {currentTeams.flatMap((team) => [
            <Button key={`a-${team.id}`} asChild variant="outline" size="sm" className="gap-2">
              <Link href={`/equipos/${team.id}/informes/asistencia`}>
                <CalendarCheck className="size-4" aria-hidden />
                <span>
                  {tGrids('attendance.title')}
                  {currentTeams.length > 1 && ` · ${team.name}`}
                </span>
              </Link>
            </Button>,
            <Button key={`m-${team.id}`} asChild variant="outline" size="sm" className="gap-2">
              <Link href={`/equipos/${team.id}/informes/minutos`}>
                <Timer className="size-4" aria-hidden />
                <span>
                  {tGrids('minutes.title')}
                  {currentTeams.length > 1 && ` · ${team.name}`}
                </span>
              </Link>
            </Button>,
          ])}
          {/* PDF del expediente (9.B-6): Route Handler con RLS heredada. */}
          <Button asChild variant="outline" size="sm" className="gap-2">
            <a href={`/${locale}/jugadores/${player.id}/pdf`}>
              <Download className="size-4" aria-hidden />
              <span>{t('export_pdf')}</span>
            </a>
          </Button>
        </div>
      </div>

      <PlayerDetailTabs
        initialTab={activeTab}
        labels={{
          info: t('tabs.info'),
          stats: t('tabs.stats'),
          history: t('tabs.history'),
        }}
        info={
          <>
            <Card>
              <CardHeader>
                <CardTitle>{t('section.basic_data')}</CardTitle>
              </CardHeader>
              <CardContent>
                <PlayerForm
                  playerId={player.id}
                  initial={player}
                  canEdit={canManage}
                  phone={
                    contact.ok ? { ok: true, value: contact.playerPhone ?? '' } : { ok: false }
                  }
                />
              </CardContent>
            </Card>

            {medical && (
              <Card>
                <CardHeader>
                  <CardTitle>{t('section.medical')}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm">
                  <p className="text-xs text-muted-foreground">{t('medical.readonly_hint')}</p>
                  <MedicalReadonlyRow label={t('medical.allergies')} value={medical.allergies} />
                  <MedicalReadonlyRow label={t('medical.medication')} value={medical.medication} />
                  <MedicalReadonlyRow
                    label={t('medical.conditions')}
                    value={medical.medical_conditions}
                  />
                  <MedicalReadonlyRow
                    label={t('medical.emergency')}
                    value={medical.emergency_contact}
                  />
                </CardContent>
              </Card>
            )}

            {canSeeNotes && (
              <Card>
                <CardHeader>
                  <CardTitle>{t('notes.section')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <PlayerNotesSection
                    playerId={player.id}
                    notes={playerNotes}
                    locale={locale}
                  />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                <CardTitle>{t('section.family')}</CardTitle>
                {canManage && (
                  <InviteTutorDialog
                    locale={locale}
                    playerId={player.id}
                    playerName={fullName}
                    canLinkPlayers={canLinkPlayers(ctx.activeClub.role)}
                  />
                )}
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {/* Un fallo al leer los contactos NO se pinta como «no hay
                    teléfono»: se dice. 'forbidden' no llega aquí (quien abre
                    esta ficha es cuerpo técnico), así que esto es un error de
                    verdad. */}
                {!contact.ok && contact.reason === 'error' && (
                  <p className="text-xs text-destructive" role="alert">
                    {t('contact.unavailable')}
                  </p>
                )}
                {tutorAccounts.length === 0 &&
                (pendingInvites ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t('family.empty')}
                  </p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {tutorAccounts.map((acc) => {
                      const profObj = (acc.profiles ?? null) as
                        | { full_name: string | null }
                        | null;
                      const name = profObj?.full_name ?? '—';
                      // El contacto viene de la RPC, no de esta consulta: el
                      // correo está en auth.users y el teléfono en una columna
                      // cerrada. Si la RPC falló, el mapa está vacío y la fila
                      // se pinta como siempre — más el aviso de abajo.
                      const c = tutorContact.get(acc.profile_id);
                      return (
                        <li
                          key={acc.id}
                          className="flex items-start justify-between gap-3 py-2"
                        >
                          <div className="flex flex-col gap-0.5">
                            <span className="font-medium">{name}</span>
                            <span className="text-xs text-muted-foreground">
                              {t(`family.relation.${acc.relation}`)}
                            </span>
                            {c?.email && (
                              <a
                                href={`mailto:${c.email}`}
                                className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                              >
                                {c.email}
                              </a>
                            )}
                            {c && (
                              <span className="text-xs">
                                {c.phone ? (
                                  <a
                                    href={`tel:${c.phone}`}
                                    className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                                  >
                                    {c.phone}
                                  </a>
                                ) : (
                                  <span className="text-muted-foreground">
                                    {t('contact.no_phone')}
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-misterfc-green">
                            {t('family.linked')}
                          </span>
                        </li>
                      );
                    })}
                    {(pendingInvites ?? []).map((inv) => (
                      <li
                        key={inv.id}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <div className="flex flex-col">
                          <span className="font-medium">{inv.email}</span>
                          {/* Qué es esta invitación: tutor, seguidor o la cuenta
                              del propio jugador. Antes, la del seguidor no tenía
                              relación y esta línea salía VACÍA: la abuela y el
                              padre se veían igual, con el mismo botón de
                              cancelar al lado. */}
                          <span className="text-xs text-muted-foreground">
                            {t(`family.invite_kind.${playerInviteKind(inv)}`)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            {t('family.pending')}
                          </span>
                          {canManage && (
                            <CancelInvitationButton
                              locale={locale}
                              invitationId={inv.id}
                              email={inv.email}
                            />
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        }
        stats={
          <>
            <Card>
              <CardHeader>
                <CardTitle>{tBadges('title')}</CardTitle>
              </CardHeader>
              <CardContent>
                <PlayerBadges badges={badges} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t('section.season_stats')}</CardTitle>
              </CardHeader>
              <CardContent>
                <PlayerSeasonStats
                  stats={aggregatedStats}
                  statsByType={matchStatsByType}
                  ratios={ratios}
                  attendance={attendance}
                  timeline={evolution}
                  seasons={seasons}
                  activeSeason={activeSeason}
                  career={career}
                />
              </CardContent>
            </Card>
          </>
        }
        history={
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <CardTitle>{t('section.history')}</CardTitle>
              {canManage && teamsForDialog.length > 0 && (
                <AssignTeamDialog
                  playerId={player.id}
                  teams={teamsForDialog}
                  hasActiveAssignment={hasActiveAssignment}
                />
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {(history ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('history.empty')}
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {(history ?? []).map((h) => {
                    // teams llega como objeto plano (FK con !inner) — el cliente
                    // de Supabase lo tipa como array, hacemos cast seguro.
                    const teamObj = (h.teams ?? null) as
                      | {
                          name: string;
                          season: string;
                          categories: { name: string };
                        }
                      | null;
                    const teamName = teamObj?.name ?? '—';
                    const catName = teamObj?.categories?.name ?? '';
                    const season = teamObj?.season ?? '';
                    const isActive = h.left_at === null;
                    return (
                      <li
                        key={h.id}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <div className="flex flex-col">
                          <span className="font-medium">{teamName}</span>
                          <span className="text-xs text-muted-foreground">
                            {catName}
                            {season ? ` · ${season}` : ''}
                          </span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {h.joined_at}
                          {h.left_at
                            ? ` → ${h.left_at}`
                            : ` · ${t('history.active')}`}
                          {isActive && (
                            <span className="ml-1 text-misterfc-green">●</span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        }
      />
    </div>
  );
}
