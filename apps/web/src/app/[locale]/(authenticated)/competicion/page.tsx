import { redirect } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { loadShellContext } from '@/lib/auth-shell';
import { PantallaIndiceCompeticion } from '@/components/competicion/pantallas';

type Props = { params: Promise<{ locale: string }> };

/**
 * Competición (decisión de Jose, 19-12-2026): todos los equipos del club con su
 * posición, sus puntos y su último resultado. Todos los roles, solo lectura; la RLS de
 * los grupos de la FFCV es la puerta.
 */
export default async function CompeticionPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  return <PantallaIndiceCompeticion clubId={ctx.activeClub.club.id} basePath="/competicion" />;
}
