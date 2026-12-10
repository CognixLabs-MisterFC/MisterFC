/**
 * Marco de la pantalla de un informe en cuadrícula (`/informes/asistencia|minutos`):
 * título, selector de equipo, rango, PDF con ese mismo rango, y la cuadrícula.
 * Decisión de Jose, 10-12-2026: primero el informe y dentro el equipo.
 */

import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, Download } from 'lucide-react';
import { reportViewQuery, type ReportView, type TeamGridHeader } from '@misterfc/core';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ReportRangeBar } from '@/components/reports/report-range-bar';
import { TeamSelect } from '@/components/reports/team-select';
import {
  currentReportMonth,
  formatLongMonth,
  formatRangeDate,
  gridReportHref,
  type GridKind,
} from '@/lib/team-grids';

function BackToReports({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Button asChild variant="ghost" size="sm">
        <Link href="/informes">
          <ArrowLeft className="size-4" aria-hidden />
          <span>{label}</span>
        </Link>
      </Button>
    </div>
  );
}

type Props = {
  locale: string;
  kind: GridKind;
  title: string;
  teams: TeamGridHeader[];
  team: TeamGridHeader;
  view: ReportView;
  legend: string;
  children: ReactNode;
};

export async function GridReportFrame({
  locale,
  kind,
  title,
  teams,
  team,
  view,
  legend,
  children,
}: Props) {
  const t = await getTranslations('team_grids');
  const thisMonth = currentReportMonth();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <BackToReports label={t('back_reports')} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {team.name} · {team.season} ·{' '}
            {t('range_label', {
              from: formatRangeDate(view.range.from, locale),
              to: formatRangeDate(view.range.to, locale),
            })}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="gap-2">
          <a href={`/${locale}/equipos/${team.id}/informes/${kind}/pdf?${reportViewQuery(view)}`}>
            <Download className="size-4" aria-hidden />
            <span>{t('export_pdf')}</span>
          </a>
        </Button>
      </div>

      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <TeamSelect teams={teams} current={team.id} label={t('team_label')} />
        <ReportRangeBar
          view={view}
          thisMonth={thisMonth}
          href={(q) => gridReportHref(kind, team.id, q)}
          hidden={{ equipo: team.id }}
          monthLabel={formatLongMonth(view.mode === 'month' ? view.month : thisMonth, locale)}
          labels={{
            season: t('range_season'),
            month: t('range_month'),
            dates: t('range_dates'),
            prevMonth: t('prev_month'),
            nextMonth: t('next_month'),
            from: t('range_from'),
            to: t('range_to'),
            apply: t('range_apply'),
          }}
        />
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 pt-6">
          {children}
          <p className="text-xs text-muted-foreground">{legend}</p>
        </CardContent>
      </Card>
    </div>
  );
}

/** Sin equipos que mirar: el mismo aviso que daba el índice. */
export async function GridReportNoTeams({ title }: { title: string }) {
  const [t, tIndex] = await Promise.all([
    getTranslations('team_grids'),
    getTranslations('reports_index'),
  ]);
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <BackToReports label={t('back_reports')} />
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {tIndex('no_teams')}
        </CardContent>
      </Card>
    </div>
  );
}
