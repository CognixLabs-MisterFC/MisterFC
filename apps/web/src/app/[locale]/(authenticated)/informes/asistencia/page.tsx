/**
 * Informe de ASISTENCIA a entrenamientos en cuadrícula, con selector de equipo y
 * rango (decisión de Jose, 10-12-2026): la temporada por meses (cada mes abre sus
 * días), un mes o unas fechas por días.
 *
 * Nunca el código de asistencia: «Si un crío faltó por lesión, eso no va en una
 * cuadrícula que ve el equipo entero» (Jose, 10-12-2026). Core ya no lo entrega.
 * Quién ve qué lo decide core; el resto, 404.
 */

import { notFound, redirect } from 'next/navigation';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Check, X } from 'lucide-react';
import {
  attendanceByMonth,
  attendanceTotalText,
  monthAttendanceText,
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
  loadTeamAttendanceGrid,
} from '@/lib/team-grids';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<ReportViewSearchParams & { equipo?: string | string[] }>;
};

export default async function AttendanceReportPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  const t = await getTranslations('team_grids');
  const screen = await loadGridScreen(ctx, await searchParams);
  if (screen.kind === 'not_found') notFound();
  if (screen.kind === 'no_teams') return <GridReportNoTeams title={t('attendance.title')} />;

  const { viewer, teams, team, view } = screen;
  const data = await loadTeamAttendanceGrid(viewer, team.id, view.range);
  if (!data) notFound();
  const { grid } = data;
  const headers = { dorsal: t('col_dorsal'), player: t('col_player'), total: t('col_total') };

  let body;
  if (grid.rows.length === 0) {
    body = <p className="text-sm text-muted-foreground">{t('no_players')}</p>;
  } else if (grid.columns.length === 0) {
    body = <p className="text-sm text-muted-foreground">{t('attendance.empty')}</p>;
  } else if (view.mode === 'season') {
    const byMonth = attendanceByMonth(grid);
    body = (
      <TeamGridTable
        headers={headers}
        columns={byMonth.months.map((m) => ({
          key: m,
          label: formatGridMonth(m, locale),
          href: gridReportHref('asistencia', team.id, reportViewQuery({ mode: 'month', month: m })),
        }))}
        rows={byMonth.rows.map(({ row, cells }) => ({
          key: row.player.playerId,
          dorsal: row.player.dorsal,
          firstName: row.player.firstName,
          lastName: row.player.lastName,
          total: attendanceTotalText(row),
          cells: cells.map(monthAttendanceText),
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
          title: c.title,
        }))}
        rows={grid.rows.map((r) => ({
          key: r.player.playerId,
          dorsal: r.player.dorsal,
          firstName: r.player.firstName,
          lastName: r.player.lastName,
          total: attendanceTotalText(r),
          cells: r.cells.map((cell, i) =>
            cell === 'attended' ? (
              <Check
                key={grid.columns[i]?.eventId ?? i}
                className="mx-auto size-4 text-emerald-600"
                aria-label={t('attendance.attended')}
              />
            ) : cell === 'missed' ? (
              <X
                key={grid.columns[i]?.eventId ?? i}
                className="mx-auto size-4 text-red-500"
                aria-label={t('attendance.missed')}
              />
            ) : null,
          ),
        }))}
      />
    );
  }

  return (
    <GridReportFrame
      locale={locale}
      kind="asistencia"
      title={t('attendance.title')}
      teams={teams}
      team={team}
      view={view}
      legend={view.mode === 'season' ? t('attendance.legend_season') : t('attendance.legend')}
    >
      {body}
    </GridReportFrame>
  );
}
