import { setRequestLocale, getTranslations } from 'next-intl/server';
import {
  CUBRE_DE_LA_FUENTE,
  FUENTES_FFCV,
  SECCIONES_FFCV,
  estadoParaPintar,
  proximaProgramada,
  seccionEjecutable,
  type EstadoDeDescarga,
  type SeccionFfcv,
} from '@misterfc/core';
import { requireSuperadmin } from '@/lib/platform/guard';
import { intlLocale } from '@/lib/intl-locale';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ClubPicker } from './club-picker';
import { FuenteForm } from './fuente-form';
import { SeccionesFfcv, type SeccionVista } from './secciones';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ club?: string }>;
};

/**
 * EL PORTAL FEDERADO (decisión de Jose, 19-12-2026). Por club: la fuente de los datos
 * (la web del club o la API de la FFCV), y las seis secciones con su botón, su última
 * descarga y su próxima programada. Todo manual: la próxima programada se ENSEÑA, no
 * dispara nada.
 *
 * Solo superadmin: lo guarda el layout de /platform (`requireSuperadmin`), y las rutas
 * de descarga y la action vuelven a preguntarlo.
 */
export default async function PlatformFfcvPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { club: clubParam } = await searchParams;

  const { supabase } = await requireSuperadmin(locale);
  const t = await getTranslations('platform.ffcv');

  const { data: listado } = await supabase.rpc('platform_list_clubs');
  const clubs = (listado ?? [])
    .map((c) => ({ id: c.id, name: c.name }))
    .sort((a, b) => a.name.localeCompare(b.name, intlLocale(locale)));
  const club = clubs.find((c) => c.id === clubParam) ?? null;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t('title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>
      <ClubPicker clubs={clubs} elegido={club?.id ?? null} />
      {club ? (
        <PortalDelClub clubId={club.id} locale={locale} />
      ) : (
        <p className="text-sm text-muted-foreground">{t('elige_club')}</p>
      )}
    </div>
  );
}

async function PortalDelClub({ clubId, locale }: { clubId: string; locale: string }) {
  const { supabase } = await requireSuperadmin(locale);
  const t = await getTranslations('platform.ffcv');

  const [{ data: config, error: errorConfig }, { data: runs, error: errorRuns }] =
    await Promise.all([
      supabase
        .from('ffcv_club_sources')
        .select('source, web_base_url')
        .eq('club_id', clubId)
        .maybeSingle(),
      supabase
        .from('ffcv_sync_runs')
        .select('section, status, started_at, created, updated, unchanged, omitted, teams_failed')
        .eq('club_id', clubId)
        .order('started_at', { ascending: false })
        .limit(200),
    ]);

  const fuenteId =
    config && (FUENTES_FFCV as readonly string[]).includes(config.source)
      ? (config.source as (typeof FUENTES_FFCV)[number])
      : null;
  const cubre = fuenteId ? CUBRE_DE_LA_FUENTE[fuenteId] : new Set<SeccionFfcv>();

  const ahoraIso = new Date().toISOString();
  const fmtCuando = new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  });
  // `desde`/`hasta` son días (AAAA-MM-DD): se pintan a mediodía UTC para que ningún huso
  // los mueva de día.
  const fmtDia = new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const dia = (d: string) => fmtDia.format(new Date(`${d}T12:00:00Z`));

  const secciones: SeccionVista[] = SECCIONES_FFCV.map((id) => {
    // La primera de la lista es la última: vienen ordenadas por `started_at` desc.
    const run = (runs ?? []).find((r) => r.section === id);
    const proxima = proximaProgramada(id, ahoraIso);
    return {
      id,
      cubierta: fuenteId !== null && seccionEjecutable({ cubre }, id),
      ultima: run
        ? {
            estado: estadoParaPintar(
              { status: run.status as EstadoDeDescarga, started_at: run.started_at },
              ahoraIso,
            ),
            cuando: fmtCuando.format(new Date(run.started_at)),
            creados: run.created ?? 0,
            actualizados: run.updated ?? 0,
            iguales: run.unchanged ?? 0,
            omitidos: run.omitted ?? 0,
            equiposMal: run.teams_failed ?? 0,
          }
        : null,
      proxima: proxima ? { desde: dia(proxima.desde), hasta: dia(proxima.hasta) } : null,
    };
  });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t('fuente.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <FuenteForm
            clubId={clubId}
            actual={
              fuenteId ? { source: fuenteId, webBaseUrl: config?.web_base_url ?? null } : null
            }
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t('secciones_title')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {/* Una lectura caída no se pinta como «sin fuente» ni como «nunca descargada». */}
          {(errorConfig || errorRuns) && (
            <p className="text-sm text-destructive">{t('errors.lectura')}</p>
          )}
          <SeccionesFfcv clubId={clubId} hayFuente={fuenteId !== null} secciones={secciones} />
        </CardContent>
      </Card>
    </>
  );
}
