import { getTranslations } from 'next-intl/server';
import {
  calendarioDelEquipo,
  jornadaInicial,
  type JornadaVista,
  type PartidoDelCalendario,
  type PestanaDeCompeticion,
  type SancionDeGrupo,
  type VistaDelEquipo,
} from '@misterfc/core';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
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
import { PestanasCompeticion } from './pestanas-competicion';
import { SancionesFiltradas } from './sanciones-filtradas';
import { SelectorDeJornada } from './selector-de-jornada';
import { SignoResultado } from './signo-resultado';

/**
 * Competición — la pantalla de un equipo, en cuatro pestañas (decisión de Jose,
 * 20-12-2026): la clasificación del grupo con su fila resaltada (por código FFCV, lo
 * decide core), el calendario del equipo, los resultados del grupo jornada a jornada y
 * las sanciones con sus filtros. La comparten el miembro y el seguidor.
 */
export async function VistaEquipoCompeticion({
  vista,
  locale,
  pestana,
  jornadaPedida,
}: {
  vista: VistaDelEquipo;
  locale: string;
  /** La pestaña con la que abre (la de `?tab=`, o Clasificación). */
  pestana: PestanaDeCompeticion;
  /** La jornada de `?jornada=`, si la URL trae una; se usa solo si existe en el grupo. */
  jornadaPedida: number | null;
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

  const codigo = vista.equipo.codigo;
  const calendario = codigo
    ? calendarioDelEquipo(
        vista.jornadas.flatMap((j) => j.partidos),
        codigo,
      )
    : [];
  const inicial = vista.jornadas.some((j) => j.jornada === jornadaPedida)
    ? jornadaPedida
    : jornadaInicial(vista.jornadas);

  const clasificacion = (
    <Card>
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
  );

  return (
    <PestanasCompeticion
      inicial={pestana}
      etiquetas={{
        clasificacion: t('tabs.clasificacion'),
        calendario: t('tabs.calendario'),
        resultados: t('tabs.resultados'),
        sanciones: t('tabs.sanciones'),
      }}
      clasificacion={clasificacion}
      calendario={
        <Card>
          <CardContent>
            {calendario.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('team.no_team_matches')}</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {calendario.map((p) => (
                  <PartidoDelEquipo key={p.acta} partido={p} locale={locale} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      }
      resultados={
        <Card>
          <CardContent>
            {inicial === null ? (
              <p className="text-sm text-muted-foreground">{t('team.no_matches')}</p>
            ) : (
              <SelectorDeJornada
                inicial={inicial}
                jornadas={vista.jornadas.map((j) => ({
                  jornada: j.jornada,
                  contenido: <Jornada jornada={j} locale={locale} />,
                }))}
              />
            )}
          </CardContent>
        </Card>
      }
      sanciones={
        <Card>
          <CardContent>
            {vista.sanciones.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('team.no_sanctions')}</p>
            ) : (
              <SancionesFiltradas
                sanciones={vista.sanciones}
                filas={Object.fromEntries(
                  vista.sanciones.map((s) => [
                    s.id,
                    <Sancion key={s.id} sancion={s} locale={locale} />,
                  ]),
                )}
              />
            )}
          </CardContent>
        </Card>
      }
    />
  );
}

async function Jornada({ jornada, locale }: { jornada: JornadaVista; locale: string }) {
  const t = await getTranslations('competicion');
  return (
    <section className="flex flex-col gap-1">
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

/** Una fila del calendario: jornada y fecha, local o visitante, rival y resultado. */
async function PartidoDelEquipo({
  partido,
  locale,
}: {
  partido: PartidoDelCalendario;
  locale: string;
}) {
  const t = await getTranslations('competicion');
  return (
    <li className="grid grid-cols-[3rem_4.5rem_1fr_auto] items-center gap-2 py-2 text-sm">
      <span className="text-xs text-muted-foreground">
        {t('team.round_short', { n: partido.jornada })}
      </span>
      <span className="text-xs text-muted-foreground">
        {partido.fecha ? fechaCorta(partido.fecha, locale) : '—'}
      </span>
      <span className="flex min-w-0 items-center gap-2">
        <Badge variant="outline" className="shrink-0">
          {partido.enCasa ? t('team.home') : t('team.away')}
        </Badge>
        <span className="truncate">{partido.rival}</span>
      </span>
      <span className="flex items-center justify-end gap-2 tabular-nums">
        {partido.resultado ? (
          <>
            <span>
              {partido.resultado.golesAFavor} - {partido.resultado.golesEnContra}
            </span>
            <SignoResultado signo={partido.resultado.signo} />
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            {partido.estado === 'aplazado' || partido.estado === 'suspendido'
              ? t(`status.${partido.estado}`)
              : partido.hora
                ? partido.hora.slice(0, 5)
                : t('status.pendiente')}
          </span>
        )}
      </span>
    </li>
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
        {sancion.round !== null && ` · ${t('team.round', { n: sancion.round })}`}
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
