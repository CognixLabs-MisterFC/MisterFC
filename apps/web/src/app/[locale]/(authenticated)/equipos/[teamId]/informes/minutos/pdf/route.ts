/**
 * PDF del informe de MINUTOS por equipo (cuadrícula), con el MISMO rango que la
 * página (temporada, mes o fechas, leído con `reportViewFromSearch`). La temporada
 * sale por meses, como en pantalla (decisión de Jose, 10-12-2026). Sesión de la web
 * (cookie) o token de la app (bearer, como «Mi informe»), y el mismo recorte que la
 * página: core decide quién ve qué; null → 404. Celdas con el MISMO
 * texto que la página (`minutesCellText`): «0», «—» y vacía no se confunden.
 */

import { getTranslations } from 'next-intl/server';
import {
  formatPlayerName,
  minutesByMonth,
  minutesCellText,
  type MinutesCell,
  type MinutesGridRow,
} from '@misterfc/core';
import { clubLogoDataUrl } from '@/lib/pdf/club-logo-data';
import { pdfResponse, slugForFile } from '@/lib/pdf/shared';
import { TeamGridPdfDocument, type GridPdfColumn, type GridPdfRow } from '@/lib/pdf/team-grid-pdf';
import {
  formatGridDate,
  formatRangeDate,
  formatGridMonth,
  gridViewerFromRequest,
  loadTeamGridHeader,
  loadTeamMinutesGrid,
  reportViewFromSearch,
} from '@/lib/team-grids';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function row(r: MinutesGridRow, cells: MinutesCell[]): GridPdfRow {
  const { dorsal, firstName, lastName } = r.player;
  return {
    key: r.player.playerId,
    label: `${dorsal != null ? `${dorsal}. ` : ''}${formatPlayerName(firstName, lastName)}`,
    total: String(r.totalMinutes),
    cells: cells.map((cell) => ({ kind: 'text' as const, text: minutesCellText(cell) })),
  };
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string; teamId: string }> },
): Promise<Response> {
  const { locale, teamId } = await params;

  // Cookie (web) o bearer (app nativa); cliente del usuario, nunca admin.
  const viewer = await gridViewerFromRequest(req, teamId);
  if (viewer === 'unauthorized') return new Response('Unauthorized', { status: 401 });
  if (viewer === 'not_found') return new Response('Not found', { status: 404 });

  // La temporada es la del equipo: hace falta antes de pedir la cuadrícula.
  const header = await loadTeamGridHeader(viewer, teamId);
  if (!header) return new Response('Not found', { status: 404 });
  const view = reportViewFromSearch(
    Object.fromEntries(new URL(req.url).searchParams),
    header.season,
  );
  const { range } = view;
  const data = await loadTeamMinutesGrid(viewer, teamId, range);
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
        ? t('minutes.empty')
        : null;

  // Temporada: una columna por mes (cabe en una página); mes y fechas: por días.
  const byMonth = view.mode === 'season' ? minutesByMonth(grid) : null;
  const columns: GridPdfColumn[] = byMonth
    ? byMonth.months.map((m) => ({ key: m, label: formatGridMonth(m, locale) }))
    : grid.columns.map((c) => ({ key: c.eventId, label: formatGridDate(c.date, locale) }));
  const rows: GridPdfRow[] = byMonth
    ? byMonth.rows.map(({ row: r, cells }) => row(r, cells))
    : grid.rows.map((r) => row(r, r.cells));

  const doc = TeamGridPdfDocument({
    clubName: club?.name ?? 'MisterFC',
    logoDataUrl,
    title: t('minutes.title'),
    subtitle: `${team.name} · ${team.season} · ${t('range_label', {
      from: formatRangeDate(range.from, locale),
      to: formatRangeDate(range.to, locale),
    })}`,
    legend: view.mode === 'season' ? t('minutes.legend_season') : t('minutes.legend'),
    emptyText: empty,
    headers: { player: t('col_player'), total: t('col_total') },
    columns,
    rows,
  });

  return pdfResponse(
    doc,
    `${t('minutes.file')}-${slugForFile(team.name)}-${range.from}-${range.to}.pdf`,
  );
}
