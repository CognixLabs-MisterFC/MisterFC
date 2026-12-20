import { redirect } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { loadShellContext } from '@/lib/auth-shell';
import { PantallaEquipoCompeticion } from '@/components/competicion/pantallas';

type Props = { params: Promise<{ locale: string; teamId: string }> };

/** Competición de un equipo: clasificación del grupo, jornadas y sanciones. */
export default async function CompeticionEquipoPage({ params }: Props) {
  const { locale, teamId } = await params;
  setRequestLocale(locale);

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  return (
    <PantallaEquipoCompeticion
      clubId={ctx.activeClub.club.id}
      teamId={teamId}
      basePath="/competicion"
      locale={locale}
    />
  );
}
