/**
 * Informes por equipo en cuadrícula (asistencia y minutos): carga para la página y
 * para el PDF, con la sesión del usuario. Quién ve qué lo decide core
 * (`getTeam*GridFromClient`): null = este usuario no ve ese equipo.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createSupabaseServerClient,
  getTeamAttendanceGridFromClient,
  getTeamMinutesGridFromClient,
  listReportTeamsFromClient,
  resolveReportRange,
  resolveTeamReportViewerFromClient,
  type Database,
  type ReportRange,
  type ReportRangeSearchParams,
  type Role,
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

/**
 * El rango del informe a partir de la URL (`?desde=&hasta=`), con «hoy» de ahora.
 * Lo llaman la página y la ruta del PDF: los dos ven el mismo rango.
 */
export function reportRangeFromSearch(sp: ReportRangeSearchParams): ReportRange {
  return resolveReportRange(sp, Date.now());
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
