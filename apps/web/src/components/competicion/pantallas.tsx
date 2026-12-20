import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, Trophy } from 'lucide-react';
import { pestanaDeCompeticion } from '@misterfc/core';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import {
  loadIndiceCompeticion,
  loadVistaCompeticion,
} from '@/app/[locale]/(authenticated)/competicion/queries';
import { ErrorCompeticion } from './error-competicion';
import { IndiceCompeticion } from './indice-competicion';
import { VistaEquipoCompeticion } from './vista-equipo-competicion';

/**
 * Competición — las dos pantallas enteras, con su cabecera. Las montan las páginas del
 * miembro (`/competicion`) y del seguidor (`/spectator/competicion`): cada una resuelve
 * su club (club activo / club del jugador seguido) y su `basePath`.
 */
export async function PantallaIndiceCompeticion({
  clubId,
  basePath,
}: {
  clubId: string;
  basePath: string;
}) {
  const t = await getTranslations('competicion');
  const lectura = await loadIndiceCompeticion(clubId);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-3">
        <Trophy className="size-6" aria-hidden />
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
      </div>
      {lectura.ok ? (
        <IndiceCompeticion filas={lectura.datos} basePath={basePath} />
      ) : (
        <ErrorCompeticion />
      )}
    </div>
  );
}

export async function PantallaEquipoCompeticion({
  clubId,
  teamId,
  basePath,
  locale,
  tab,
  jornada,
}: {
  clubId: string;
  teamId: string;
  basePath: string;
  locale: string;
  /** `?tab=` y `?jornada=` de la URL, tal cual llegan. */
  tab: string | string[] | undefined;
  jornada: string | string[] | undefined;
}) {
  const t = await getTranslations('competicion');
  const lectura = await loadVistaCompeticion(clubId, teamId);
  if (!lectura.ok && lectura.motivo === 'no_encontrado') notFound();
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div>
        <Button asChild variant="ghost" size="sm">
          <Link href={basePath}>
            <ArrowLeft className="size-4" aria-hidden />
            <span>{t('back')}</span>
          </Link>
        </Button>
      </div>
      {lectura.ok ? (
        <>
          <h1 className="text-3xl font-bold tracking-tight">{lectura.datos.equipo.nombre}</h1>
          <VistaEquipoCompeticion
            vista={lectura.datos}
            locale={locale}
            pestana={pestanaDeCompeticion(primero(tab))}
            jornadaPedida={numeroDeJornada(primero(jornada))}
          />
        </>
      ) : (
        <ErrorCompeticion />
      )}
    </div>
  );
}

/** Un parámetro de la URL repetido (`?tab=a&tab=b`) se toma por el primero. */
function primero(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** `?jornada=` como número, o null si no es un entero positivo. */
function numeroDeJornada(v: string | undefined): number | null {
  return v !== undefined && /^[1-9]\d{0,3}$/.test(v) ? Number(v) : null;
}
