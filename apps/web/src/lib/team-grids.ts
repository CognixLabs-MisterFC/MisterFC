/**
 * Informes por equipo en cuadrícula (asistencia y minutos): carga para la página y
 * para el PDF, con la sesión del usuario. Quién ve qué lo decide core
 * (`getTeam*GridFromClient`): null = este usuario no ve ese equipo.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createSupabaseServerClient,
  dayBucketMadrid,
  getTeamAttendanceGridFromClient,
  getTeamGridHeaderFromClient,
  getTeamMinutesGridFromClient,
  listReportTeamsFromClient,
  resolveReportView,
  resolveTeamReportViewerFromClient,
  type Database,
  type ReportRange,
  type ReportView,
  type ReportViewSearchParams,
  type Role,
  type TeamGridHeader,
} from '@misterfc/core';
import { createCookieAdapter } from '@/lib/supabase-cookies';
import type { ShellContext } from '@/lib/auth-shell';
import { intlLocale } from '@/lib/intl-locale';
import { resolveUserFromRequest } from '@/lib/resolve-user';

/** Quién mira la cuadrícula: su cliente (nunca admin), su club y su rol. */
export type GridViewer = {
  supabase: SupabaseClient<Database>;
  clubId: string;
  role: Role;
  userId: string;
};

/** Para las páginas: la sesión de la web y su club activo. */
export async function gridViewerFromShell(ctx: ShellContext): Promise<GridViewer> {
  return {
    supabase: createSupabaseServerClient(await createCookieAdapter()),
    clubId: ctx.activeClub.club.id,
    role: ctx.activeClub.role as Role,
    userId: ctx.user.id,
  };
}

/**
 * Para las rutas del PDF: cookie (web, con su club activo, como antes) o
 * `Authorization: Bearer` (app nativa, como el PDF de «Mi informe»). Con el token
 * no hay club activo: el club sale del equipo y el rol, de la membresía viva en
 * ese club (core).
 */
export async function gridViewerFromRequest(
  req: Request,
  teamId: string,
): Promise<GridViewer | 'unauthorized' | 'not_found'> {
  const auth = await resolveUserFromRequest(req);
  if (!auth) return 'unauthorized';
  if (auth.shell) {
    return {
      supabase: auth.supabase,
      clubId: auth.shell.activeClub.club.id,
      role: auth.shell.activeClub.role as Role,
      userId: auth.user.id,
    };
  }
  const viewer = await resolveTeamReportViewerFromClient(auth.supabase, {
    teamId,
    userId: auth.user.id,
  });
  if (!viewer) return 'not_found';
  return { supabase: auth.supabase, ...viewer, userId: auth.user.id };
}

function gridParams(viewer: GridViewer, teamId: string, range: ReportRange) {
  return { clubId: viewer.clubId, role: viewer.role, userId: viewer.userId, teamId, range };
}

export async function loadTeamAttendanceGrid(
  viewer: GridViewer,
  teamId: string,
  range: ReportRange,
) {
  return getTeamAttendanceGridFromClient(viewer.supabase, gridParams(viewer, teamId, range));
}

export async function loadTeamMinutesGrid(viewer: GridViewer, teamId: string, range: ReportRange) {
  return getTeamMinutesGridFromClient(viewer.supabase, gridParams(viewer, teamId, range));
}

/** Equipos que el índice `/informes` enseña: los mismos que las cuadrículas abren. */
export async function loadReportTeams(ctx: ShellContext) {
  const supabase = createSupabaseServerClient(await createCookieAdapter());
  return listReportTeamsFromClient(supabase, {
    clubId: ctx.activeClub.club.id,
    role: ctx.activeClub.role as Role,
    userId: ctx.user.id,
  });
}

/** Nombre y temporada del equipo (para resolver «temporada»); no decide si se ve. */
export async function loadTeamGridHeader(viewer: GridViewer, teamId: string) {
  return getTeamGridHeaderFromClient(viewer.supabase, { clubId: viewer.clubId, teamId });
}

/**
 * El rango del informe a partir de la URL (temporada, mes o fechas), con «hoy» de
 * ahora y la temporada del EQUIPO. Lo llaman la página y la ruta del PDF: los dos
 * ven el mismo rango.
 */
export function reportViewFromSearch(sp: ReportViewSearchParams, season: string): ReportView {
  return resolveReportView(sp, Date.now(), season);
}

export type GridKind = 'asistencia' | 'minutos';

/**
 * Pantalla de un informe en cuadrícula (`/informes/asistencia|minutos`): los equipos
 * del selector y el que se mira (`?equipo=`, o el primero de la lista), con su rango.
 * Un `?equipo=` fuera de la lista (p. ej. de otra temporada) se intenta igual: lo que
 * decide si se ve es la cuadrícula, y si no, 404.
 */
export async function loadGridScreen(
  ctx: ShellContext,
  sp: ReportViewSearchParams & { equipo?: string | string[] },
): Promise<
  | { kind: 'no_teams' }
  | { kind: 'not_found' }
  | {
      kind: 'ok';
      viewer: GridViewer;
      teams: TeamGridHeader[];
      team: TeamGridHeader;
      view: ReportView;
    }
> {
  const viewer = await gridViewerFromShell(ctx);
  const teams = await loadReportTeams(ctx);
  const wanted = Array.isArray(sp.equipo) ? sp.equipo[0] : sp.equipo;
  let team = wanted ? teams.find((t) => t.id === wanted) : teams[0];
  if (!team && wanted) {
    const header = await loadTeamGridHeader(viewer, wanted);
    if (!header) return { kind: 'not_found' };
    team = header;
  }
  if (!team) return { kind: 'no_teams' };
  const selected = team;
  const options = teams.some((t) => t.id === selected.id) ? teams : [...teams, selected];
  return {
    kind: 'ok',
    viewer,
    teams: options,
    team: selected,
    view: reportViewFromSearch(sp, selected.season),
  };
}

/** Mes de hoy en Madrid, 'YYYY-MM': el selector de mes no pasa de aquí. */
export function currentReportMonth(): string {
  return dayBucketMadrid(new Date()).slice(0, 7);
}

/** Enlace a la pantalla de un informe, con su equipo y la query del rango. */
export function gridReportHref(kind: GridKind, teamId: string, viewQuery: string): string {
  return `/informes/${kind}?${new URLSearchParams({ equipo: teamId }).toString()}&${viewQuery}`;
}

/** Mes 'YYYY-MM' corto («sept 26»), para la cabecera de la columna. */
export function formatGridMonth(month: string, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}

/** Mes 'YYYY-MM' largo («diciembre de 2026»), para el selector de mes. */
export function formatLongMonth(month: string, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}

/** Fecha civil 'YYYY-MM-DD' corta (día y mes) en el idioma del usuario. */
export function formatGridDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Fecha civil 'YYYY-MM-DD' completa, para el subtítulo del rango. */
export function formatRangeDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}
