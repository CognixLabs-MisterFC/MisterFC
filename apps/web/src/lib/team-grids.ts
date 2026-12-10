/**
 * Informes por equipo en cuadrícula (asistencia y minutos): carga para la página y
 * para el PDF, con la sesión del usuario. Quién ve qué lo decide core
 * (`getTeam*GridFromClient`): null = este usuario no ve ese equipo.
 */

import {
  createSupabaseServerClient,
  getTeamAttendanceGridFromClient,
  getTeamMinutesGridFromClient,
  listReportTeamsFromClient,
  resolveReportRange,
  type ReportRange,
  type ReportRangeSearchParams,
  type Role,
} from '@misterfc/core';
import { createCookieAdapter } from '@/lib/supabase-cookies';
import type { ShellContext } from '@/lib/auth-shell';
import { intlLocale } from '@/lib/intl-locale';

async function gridParams(ctx: ShellContext, teamId: string, range: ReportRange) {
  const supabase = createSupabaseServerClient(await createCookieAdapter());
  return {
    supabase,
    params: {
      clubId: ctx.activeClub.club.id,
      role: ctx.activeClub.role as Role,
      userId: ctx.user.id,
      teamId,
      range,
    },
  };
}

export async function loadTeamAttendanceGrid(
  ctx: ShellContext,
  teamId: string,
  range: ReportRange,
) {
  const { supabase, params } = await gridParams(ctx, teamId, range);
  return getTeamAttendanceGridFromClient(supabase, params);
}

export async function loadTeamMinutesGrid(ctx: ShellContext, teamId: string, range: ReportRange) {
  const { supabase, params } = await gridParams(ctx, teamId, range);
  return getTeamMinutesGridFromClient(supabase, params);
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
