/**
 * Informe por equipo: MINUTOS jugados en cuadrícula (jugadores × partidos
 * cerrados), con el total de minutos como primera columna.
 *
 * «0» convocado sin jugar, «—» no convocado: «La diferencia entre «0» y «—» es lo
 * que da valor al informe» (Jose, 10-12-2026). Fuera del equipo, VACÍA: ver
 * `minutesCellText` en core.
 *
 * Quién ve qué lo decide core: dirección y los entrenadores de ESTE equipo, el
 * equipo entero; una cuenta de jugador o familia, solo sus filas; el resto, 404.
 */

import { notFound, redirect } from 'next/navigation';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { ArrowLeft, Download } from 'lucide-react';
import { minutesCellText, reportRangeQuery, type ReportRangeSearchParams } from '@misterfc/core';
import { loadShellContext } from '@/lib/auth-shell';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ReportRangeForm } from '@/components/reports/report-range-form';
import { TeamGridTable } from '@/components/reports/team-grid-table';
import {
  formatGridDate,
  formatRangeDate,
  gridViewerFromShell,
  loadTeamMinutesGrid,
  reportRangeFromSearch,
} from '@/lib/team-grids';

type Props = {
  params: Promise<{ locale: string; teamId: string }>;
  searchParams: Promise<ReportRangeSearchParams>;
};

export default async function TeamMinutesGridPage({ params, searchParams }: Props) {
  const { locale, teamId } = await params;
  setRequestLocale(locale);

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  const range = reportRangeFromSearch(await searchParams);
  const data = await loadTeamMinutesGrid(await gridViewerFromShell(ctx), teamId, range);
  if (!data) notFound();

  const t = await getTranslations('team_grids');
  const { team, grid } = data;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/equipos/${teamId}`}>
            <ArrowLeft className="size-4" aria-hidden />
            <span>{t('back')}</span>
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col">
          <h1 className="text-3xl font-bold tracking-tight">{t('minutes.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {team.name} · {team.season} ·{' '}
            {t('range_label', {
              from: formatRangeDate(range.from, locale),
              to: formatRangeDate(range.to, locale),
            })}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="gap-2">
          <a href={`/${locale}/equipos/${teamId}/informes/minutos/pdf?${reportRangeQuery(range)}`}>
            <Download className="size-4" aria-hidden />
            <span>{t('export_pdf')}</span>
          </a>
        </Button>
      </div>

      <ReportRangeForm
        from={range.from}
        to={range.to}
        labels={{ from: t('range_from'), to: t('range_to'), apply: t('range_apply') }}
      />

      <Card>
        <CardContent className="flex flex-col gap-3 pt-6">
          {grid.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('no_players')}</p>
          ) : grid.columns.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('minutes.empty')}</p>
          ) : (
            <TeamGridTable
              headers={{ dorsal: t('col_dorsal'), player: t('col_player'), total: t('col_total') }}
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
          )}
          <p className="text-xs text-muted-foreground">{t('minutes.legend')}</p>
        </CardContent>
      </Card>
    </div>
  );
}
