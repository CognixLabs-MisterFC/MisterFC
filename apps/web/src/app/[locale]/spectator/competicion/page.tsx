import { redirect } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { loadSpectatorContext } from '@/lib/spectator-shell';
import { PantallaIndiceCompeticion } from '@/components/competicion/pantallas';

type Props = { params: Promise<{ locale: string }> };

/**
 * Competición del seguidor: la MISMA pantalla que la del miembro, sobre el club del
 * jugador seguido. La RLS de los grupos ya abre la lectura al seguidor del club.
 */
export default async function SpectatorCompeticionPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  const ctx = await loadSpectatorContext();
  if (!ctx) redirect(`/${locale}/`);

  return (
    <PantallaIndiceCompeticion clubId={ctx.activePlayer.clubId} basePath="/spectator/competicion" />
  );
}
