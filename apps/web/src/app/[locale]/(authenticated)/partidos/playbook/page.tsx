/**
 * 09-12-2026 — Entrada «Playbook» del hub Partidos (decisión de Jose).
 *
 * El Playbook es POR EQUIPO (`/equipos/[teamId]/jugadas`) y la entrada del menú no
 * lleva equipo. Mismo patrón que /estadisticas-equipo:
 *  - 1 equipo  → directo a su playbook.
 *  - varios    → selector.
 *  - 0         → estado vacío.
 *
 * Vive DEBAJO de /partidos y no como ruta de primer nivel: toda carpeta de primer
 * nivel tendría que estar en `is_reserved_slug` (censo `slugs-reservados-censo`),
 * y eso es una migración. Colgada del hub no reserva nada.
 *
 * Los equipos salen de `loadStatsTeams`, que resuelve justo «qué equipos de la
 * temporada activa ve este rol» (entrenador: los suyos por team_staff; dirección y
 * coordinación: todos los del club). Se reutiliza en vez de copiar la consulta.
 *
 * Solo staff, como el propio playbook (`STAFF_ROLES`). Jugador/familia → /perfil.
 */
import { redirect } from 'next/navigation';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { BookOpen } from 'lucide-react';
import { STAFF_ROLES, type Role } from '@misterfc/core';
import { loadShellContext } from '@/lib/auth-shell';
import { Link } from '@/i18n/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { loadStatsTeams } from '../../estadisticas-equipo/queries';

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function PlaybookEquipoPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  const role = ctx.activeClub.role as Role;
  if (!STAFF_ROLES.includes(role)) redirect(`/${locale}/perfil`);

  const teams = await loadStatsTeams(role, ctx.activeClub.membershipId, ctx.activeClub.club.id);

  // 1 equipo → directo a su playbook.
  if (teams.length === 1) {
    redirect(`/${locale}/equipos/${teams[0]!.id}/jugadas`);
  }

  const t = await getTranslations('playbook_equipo');

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-3">
        <BookOpen className="size-6" aria-hidden />
        <div className="flex flex-col">
          <h1 className="text-3xl font-bold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('pick_team')}</p>
        </div>
      </div>

      {teams.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {t('no_teams')}
          </CardContent>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {teams.map((team) => (
            <li key={team.id}>
              <Link
                href={`/equipos/${team.id}/jugadas`}
                className="block rounded-xl transition hover:scale-[1.01]"
              >
                <Card className="h-full border-l-4" style={{ borderLeftColor: team.color }}>
                  <CardContent className="flex flex-col gap-0.5 py-4">
                    <span className="font-medium">{team.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {team.category_name} · {team.season}
                    </span>
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
