import { getTranslations } from 'next-intl/server';
import type { JornadaVista, SancionDeGrupo, VistaDelEquipo } from '@misterfc/core';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { intlLocale } from '@/lib/intl-locale';
import { cn } from '@/lib/utils';

/**
 * Competición — la pantalla de un equipo: la clasificación del grupo con su fila
 * resaltada (por código FFCV, lo decide core), los resultados jornada a jornada y sus
 * sanciones. La comparten el miembro y el seguidor.
 */
export async function VistaEquipoCompeticion({
  vista,
  locale,
}: {
  vista: VistaDelEquipo;
  locale: string;
}) {
  const t = await getTranslations('competicion');

  if (vista.estado !== 'con_datos') {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {vista.estado === 'sin_datos' ? t('team.no_data') : t('team.not_linked')}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('team.standings')}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {vista.clasificacion.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('team.no_standings')}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10 text-right">{t('cols.position')}</TableHead>
                  <TableHead>{t('cols.team')}</TableHead>
                  <TableHead className="text-right" title={t('cols.played_label')}>
                    {t('cols.played')}
                  </TableHead>
                  <TableHead className="text-right" title={t('cols.won_label')}>
                    {t('cols.won')}
                  </TableHead>
                  <TableHead className="text-right" title={t('cols.drawn_label')}>
                    {t('cols.drawn')}
                  </TableHead>
                  <TableHead className="text-right" title={t('cols.lost_label')}>
                    {t('cols.lost')}
                  </TableHead>
                  <TableHead className="text-right" title={t('cols.goals_for_label')}>
                    {t('cols.goals_for')}
                  </TableHead>
                  <TableHead className="text-right" title={t('cols.goals_against_label')}>
                    {t('cols.goals_against')}
                  </TableHead>
                  <TableHead className="text-right">{t('cols.points')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vista.clasificacion.map((f) => (
                  <TableRow
                    key={f.position}
                    className={cn(f.esEste && 'bg-misterfc-green/10 font-semibold')}
                    aria-current={f.esEste ? 'true' : undefined}
                  >
                    <TableCell className="text-right tabular-nums">{f.position}</TableCell>
                    <TableCell>{f.team_name}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.played}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.won}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.drawn}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.lost}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.goals_for}</TableCell>
                    <TableCell className="text-right tabular-nums">{f.goals_against}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {f.points}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('team.rounds')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {vista.jornadas.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('team.no_matches')}</p>
          ) : (
            vista.jornadas.map((j) => <Jornada key={j.jornada} jornada={j} locale={locale} />)
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('team.sanctions')}</CardTitle>
        </CardHeader>
        <CardContent>
          {vista.sanciones.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('team.no_sanctions')}</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {vista.sanciones.map((s) => (
                <Sancion key={s.id} sancion={s} locale={locale} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

async function Jornada({ jornada, locale }: { jornada: JornadaVista; locale: string }) {
  const t = await getTranslations('competicion');
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-muted-foreground">
        {t('team.round', { n: jornada.jornada })}
      </h3>
      <ul className="flex flex-col">
        {jornada.partidos.map((p) => {
          const marcador =
            p.home_goals !== null && p.away_goals !== null
              ? `${p.home_goals} - ${p.away_goals}`
              : null;
          return (
            <li
              key={p.id}
              className={cn(
                'grid grid-cols-[4.5rem_1fr_auto_1fr] items-center gap-2 rounded-md px-2 py-1.5 text-sm',
                p.esDelEquipo && 'bg-misterfc-green/10 font-semibold',
              )}
            >
              <span className="text-xs text-muted-foreground">
                {p.match_date ? fechaCorta(p.match_date, locale) : '—'}
              </span>
              <span className="truncate text-right">{p.home_team_name}</span>
              <span className="min-w-[4rem] text-center tabular-nums">
                {p.status === 'jugado' && marcador ? (
                  marcador
                ) : (
                  <span className="text-xs font-normal text-muted-foreground">
                    {p.status === 'aplazado' || p.status === 'suspendido'
                      ? t(`status.${p.status}`)
                      : p.kickoff_time
                        ? p.kickoff_time.slice(0, 5)
                        : t('status.pendiente')}
                  </span>
                )}
              </span>
              <span className="truncate">{p.away_team_name}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function Sancion({ sancion, locale }: { sancion: SancionDeGrupo; locale: string }) {
  const t = await getTranslations('competicion');
  const tipo =
    sancion.person_kind === 'entrenador' || sancion.person_kind === 'delegado'
      ? sancion.person_kind
      : 'jugador';
  return (
    <li className="flex flex-col gap-0.5 py-2 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{sancion.person_name}</span>
        {sancion.matches_banned !== null && (
          <span className="shrink-0 tabular-nums">
            {t('team.matches_banned', { n: sancion.matches_banned })}
          </span>
        )}
      </div>
      <span className="text-muted-foreground">
        {t(`person_kind.${tipo}`)}
        {sancion.sanctioned_on && ` · ${fechaCorta(sancion.sanctioned_on, locale)}`}
        {sancion.reason && ` · ${sancion.reason}`}
      </span>
    </li>
  );
}

/** Una fecha `YYYY-MM-DD` (sin hora ni huso) como «4 oct». Se formatea en UTC para que
 * el huso del servidor no la mueva de día. */
function fechaCorta(fecha: string, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${fecha}T00:00:00Z`));
}
