/**
 * Ruta de antes del informe por equipo: ahora el informe vive en `/informes/asistencia`
 * con selector de equipo (decisión de Jose, 10-12-2026). Redirige con este equipo
 * ya elegido y el rango que traía la URL (`?desde=&hasta=` se leen como fechas).
 */

import { redirect } from 'next/navigation';

type Props = {
  params: Promise<{ locale: string; teamId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LegacyTeamGridPage({ params, searchParams }: Props) {
  const { locale, teamId } = await params;
  const query = new URLSearchParams({ equipo: teamId });
  for (const [key, value] of Object.entries(await searchParams)) {
    const one = Array.isArray(value) ? value[0] : value;
    if (one !== undefined && key !== 'equipo') query.set(key, one);
  }
  redirect(`/${locale}/informes/asistencia?${query.toString()}`);
}
