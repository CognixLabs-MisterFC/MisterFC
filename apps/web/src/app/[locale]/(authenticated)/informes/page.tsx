import { redirect } from 'next/navigation';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { CalendarCheck, Timer } from 'lucide-react';
import type { Role } from '@misterfc/core';
import { loadShellContext } from '@/lib/auth-shell';
import { loadReportTeams } from '@/lib/team-grids';
import { getNavLinks } from '@/components/shell/nav-config';
import { HubGridCards, type HubGridItem } from '@/components/shell/hub-grid';
import { Card, CardContent } from '@/components/ui/card';

type Props = {
  params: Promise<{ locale: string }>;
};

/** Informes de siempre a los que enlaza el índice, con los roles del menú. */
const OTHER_REPORTS = ['estadisticas_equipo', 'asistencia', 'informes_dev', 'mi_informe'] as const;

/**
 * Índice «Informes» (decisión de Jose, 10-12-2026): solo ENLAZA. Las entradas sueltas
 * del menú se quedan donde estaban. Arriba, las cuadrículas de asistencia y minutos de
 * cada equipo que el usuario puede abrir (staff: el equipo entero; familia: solo la
 * fila de su hijo, lo recorta core); abajo, los informes de siempre.
 */
export default async function InformesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  const role = ctx.activeClub.role as Role;
  const [teams, t, tGrids] = await Promise.all([
    loadReportTeams(ctx),
    getTranslations('reports_index'),
    getTranslations('team_grids'),
  ]);

  const others: HubGridItem[] = getNavLinks(OTHER_REPORTS, role).map((l) => ({
    key: l.key,
    href: l.href,
    icon: l.icon,
    title: t(`links.${l.key}.title`),
    description: t(`links.${l.key}.description`),
  }));

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t('title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('by_team')}</h2>
        {teams.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {t('no_teams')}
            </CardContent>
          </Card>
        ) : (
          teams.map((team) => (
            <div key={team.id} className="flex flex-col gap-2">
              <h3 className="text-sm font-medium text-muted-foreground">{team.name}</h3>
              <HubGridCards
                items={[
                  {
                    key: 'asistencia',
                    href: `/equipos/${team.id}/informes/asistencia`,
                    icon: CalendarCheck,
                    title: tGrids('attendance.title'),
                  },
                  {
                    key: 'minutos',
                    href: `/equipos/${team.id}/informes/minutos`,
                    icon: Timer,
                    title: tGrids('minutes.title'),
                  },
                ]}
              />
            </div>
          ))
        )}
      </section>

      {others.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('other')}</h2>
          <HubGridCards items={others} />
        </section>
      )}
    </div>
  );
}
