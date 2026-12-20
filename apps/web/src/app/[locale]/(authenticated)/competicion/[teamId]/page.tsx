import { redirect } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { loadShellContext } from '@/lib/auth-shell';
import { PantallaEquipoCompeticion } from '@/components/competicion/pantallas';

type Props = {
  params: Promise<{ locale: string; teamId: string }>;
  searchParams: Promise<{ tab?: string | string[]; jornada?: string | string[] }>;
};

/** Competición de un equipo: clasificación del grupo, jornadas y sanciones. */
export default async function CompeticionEquipoPage({ params, searchParams }: Props) {
  const { locale, teamId } = await params;
  const { tab, jornada } = await searchParams;
  setRequestLocale(locale);

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  return (
    <PantallaEquipoCompeticion
      clubId={ctx.activeClub.club.id}
      teamId={teamId}
      basePath="/competicion"
      locale={locale}
      tab={tab}
      jornada={jornada}
    />
  );
}
