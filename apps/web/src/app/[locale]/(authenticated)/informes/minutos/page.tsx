/**
 * Informe de MINUTOS jugados en partidos cerrados, en cuadrícula, con selector de
 * equipo y rango (decisión de Jose, 10-12-2026): la temporada por meses (cada mes
 * abre sus partidos), un mes o unas fechas por días.
 *
 * Celda: minutos; «0» convocado sin jugar; «—» no convocado; vacía fuera del equipo
 * (decisiones de Jose, 10-12-2026). Quién ve qué lo decide core; el resto, 404.
 */

import { notFound, redirect } from 'next/navigation';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import {
  minutesByMonth,
  minutesCellText,
  reportViewQuery,
  type ReportViewSearchParams,
} from '@misterfc/core';
import { loadShellContext } from '@/lib/auth-shell';
import { GridReportFrame, GridReportNoTeams } from '@/components/reports/grid-report-frame';
import { TeamGridTable } from '@/components/reports/team-grid-table';
import {
  formatGridDate,
  formatGridMonth,
  gridReportHref,
  loadGridScreen,
  loadTeamMinutesGrid,
} from '@/lib/team-grids';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<ReportViewSearchParams & { equipo?: string | string[] }>;
};

export default async function MinutesReportPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  const t = await getTranslations('team_grids');
  const screen = await loadGridScreen(ctx, await searchParams);
  if (screen.kind === 'not_found') notFound();
  if (screen.kind === 'no_teams') return <GridReportNoTeams title={t('minutes.title')} />;

  const { viewer, teams, team, view } = screen;
  const data = await loadTeamMinutesGrid(viewer, team.id, view.range);
  if (!data) notFound();
  const { grid } = data;
  const headers = { dorsal: t('col_dorsal'), player: t('col_player'), total: t('col_total') };

  let body;
  if (grid.rows.length === 0) {
    body = <p className="text-sm text-muted-foreground">{t('no_players')}</p>;
  } else if (grid.columns.length === 0) {
    body = <p className="text-sm text-muted-foreground">{t('minutes.empty')}</p>;
  } else if (view.mode === 'season') {
    const byMonth = minutesByMonth(grid);
    body = (
      <TeamGridTable
        headers={headers}
        columns={byMonth.months.map((m) => ({
          key: m,
          label: formatGridMonth(m, locale),
          href: gridReportHref('minutos', team.id, reportViewQuery({ mode: 'month', month: m })),
        }))}
        rows={byMonth.rows.map(({ row, cells }) => ({
          key: row.player.playerId,
          dorsal: row.player.dorsal,
          firstName: row.player.firstName,
          lastName: row.player.lastName,
          total: String(row.totalMinutes),
          cells: cells.map(minutesCellText),
        }))}
      />
    );
  } else {
    body = (
      <TeamGridTable
        headers={headers}
        columns={grid.columns.map((c) => ({
          key: c.eventId,
          label: formatGridDate(c.date, locale),
          title: c.opponentName ? `${c.title} · ${c.opponentName}` : c.title,
        }))}
        rows={grid.rows.map((r) => ({
          key: r.player.playerId,
          dorsal: r.player.dorsal,
          firstName: r.player.firstName,
          lastName: r.player.lastName,
          total: String(r.totalMinutes),
          cells: r.cells.map((cell) => minutesCellText(cell)),
        }))}
      />
    );
  }

  return (
    <GridReportFrame
      locale={locale}
      kind="minutos"
      title={t('minutes.title')}
      teams={teams}
      team={team}
      view={view}
      legend={view.mode === 'season' ? t('minutes.legend_season') : t('minutes.legend')}
    >
      {body}
    </GridReportFrame>
  );
}
