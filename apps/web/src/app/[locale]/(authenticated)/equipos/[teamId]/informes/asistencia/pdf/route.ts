/**
 * PDF del informe de ASISTENCIA por equipo (cuadrícula), con el MISMO rango que la
 * página (`?desde=&hasta=`, leído con `reportRangeFromSearch`). Sesión de la web
 * (cookie) o token de la app (bearer, como «Mi informe»), y el mismo recorte que la
 * página: core decide quién ve qué; null → 404. Nunca el código de
 * asistencia: solo fue / no fue.
 */

import { getTranslations } from 'next-intl/server';
import { attendanceTotalText, formatPlayerName } from '@misterfc/core';
import { clubLogoDataUrl } from '@/lib/pdf/club-logo-data';
import { pdfResponse, slugForFile } from '@/lib/pdf/shared';
import { TeamGridPdfDocument } from '@/lib/pdf/team-grid-pdf';
import {
  formatGridDate,
  formatRangeDate,
  gridViewerFromRequest,
  loadTeamAttendanceGrid,
  reportRangeFromSearch,
} from '@/lib/team-grids';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string; teamId: string }> },
): Promise<Response> {
  const { locale, teamId } = await params;

  // Cookie (web) o bearer (app nativa); cliente del usuario, nunca admin.
  const viewer = await gridViewerFromRequest(req, teamId);
  if (viewer === 'unauthorized') return new Response('Unauthorized', { status: 401 });
  if (viewer === 'not_found') return new Response('Not found', { status: 404 });

  const sp = new URL(req.url).searchParams;
  const range = reportRangeFromSearch({
    desde: sp.get('desde') ?? undefined,
    hasta: sp.get('hasta') ?? undefined,
  });
  const data = await loadTeamAttendanceGrid(viewer, teamId, range);
  if (!data) return new Response('Not found', { status: 404 });

  const { supabase } = viewer;
  const { data: club } = await supabase
    .from('clubs')
    .select('name, logo_path')
    .eq('id', viewer.clubId)
    .maybeSingle();
  const logoDataUrl = await clubLogoDataUrl(supabase, club?.logo_path ?? null);

  const t = await getTranslations({ locale, namespace: 'team_grids' });
  const { team, grid } = data;
  const empty =
    grid.rows.length === 0
      ? t('no_players')
      : grid.columns.length === 0
        ? t('attendance.empty')
        : null;

  const doc = TeamGridPdfDocument({
    clubName: club?.name ?? 'MisterFC',
    logoDataUrl,
    title: t('attendance.title'),
    subtitle: `${team.name} · ${team.season} · ${t('range_label', {
      from: formatRangeDate(range.from, locale),
      to: formatRangeDate(range.to, locale),
    })}`,
    legend: t('attendance.legend'),
    emptyText: empty,
    headers: { player: t('col_player'), total: t('col_total') },
    columns: grid.columns.map((c) => ({ key: c.eventId, label: formatGridDate(c.date, locale) })),
    rows: grid.rows.map((r) => ({
      key: r.player.playerId,
      label: `${r.player.dorsal != null ? `${r.player.dorsal}. ` : ''}${formatPlayerName(r.player.firstName, r.player.lastName)}`,
      total: attendanceTotalText(r),
      cells: r.cells.map((cell) =>
        cell === 'attended'
          ? { kind: 'check' as const }
          : cell === 'missed'
            ? { kind: 'cross' as const }
            : { kind: 'text' as const, text: '' },
      ),
    })),
  });

  return pdfResponse(
    doc,
    `${t('attendance.file')}-${slugForFile(team.name)}-${range.from}-${range.to}.pdf`,
  );
}
