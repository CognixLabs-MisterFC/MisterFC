import { redirect } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { loadSpectatorContext } from '@/lib/spectator-shell';
import { PantallaEquipoCompeticion } from '@/components/competicion/pantallas';

type Props = {
  params: Promise<{ locale: string; teamId: string }>;
  searchParams: Promise<{ tab?: string | string[]; jornada?: string | string[] }>;
};

/** Competición de un equipo, para el seguidor: la misma pantalla que la del miembro. */
export default async function SpectatorCompeticionEquipoPage({ params, searchParams }: Props) {
  const { locale, teamId } = await params;
  const { tab, jornada } = await searchParams;
  setRequestLocale(locale);

  const ctx = await loadSpectatorContext();
  if (!ctx) redirect(`/${locale}/`);

  return (
    <PantallaEquipoCompeticion
      clubId={ctx.activePlayer.clubId}
      teamId={teamId}
      basePath="/spectator/competicion"
      locale={locale}
      tab={tab}
      jornada={jornada}
    />
  );
}
