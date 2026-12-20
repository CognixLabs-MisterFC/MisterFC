import { getTranslations } from 'next-intl/server';
import { ChevronRight } from 'lucide-react';
import type { FilaDelIndice } from '@misterfc/core';
import { Link } from '@/i18n/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { SignoResultado } from './signo-resultado';

/**
 * Competición — el índice: cada equipo del club con su posición, sus puntos y su último
 * resultado. Lo comparten el miembro (`/competicion`) y el seguidor
 * (`/spectator/competicion`); solo cambia `basePath`.
 */
export async function IndiceCompeticion({
  filas,
  basePath,
}: {
  filas: FilaDelIndice[];
  basePath: string;
}) {
  const t = await getTranslations('competicion');

  if (filas.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {t('empty')}
        </CardContent>
      </Card>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {filas.map((f) => {
        const contenido = (
          <Card
            className={cn(f.estado !== 'sin_vincular' && 'transition-colors hover:bg-muted/50')}
          >
            <CardContent className="flex items-center gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{f.nombre}</p>
                {f.estado === 'con_datos' ? (
                  <p className="text-sm text-muted-foreground">
                    {f.posicion !== null
                      ? t('index.position_points', { posicion: f.posicion, puntos: f.puntos ?? 0 })
                      : t('index.not_in_standings')}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {f.estado === 'sin_datos' ? t('index.no_data') : t('index.not_linked')}
                  </p>
                )}
              </div>
              {f.ultimo && (
                <div className="flex items-center gap-2 text-sm">
                  <SignoResultado signo={f.ultimo.signo} />
                  <span className="tabular-nums">
                    {f.ultimo.golesAFavor}-{f.ultimo.golesEnContra}
                  </span>
                  <span className="hidden max-w-[12rem] truncate text-muted-foreground sm:inline">
                    {t(f.ultimo.enCasa ? 'index.vs_home' : 'index.vs_away', {
                      rival: f.ultimo.rival,
                    })}
                  </span>
                </div>
              )}
              {f.estado !== 'sin_vincular' && (
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              )}
            </CardContent>
          </Card>
        );
        return (
          <li key={f.teamId}>
            {f.estado === 'sin_vincular' ? (
              contenido
            ) : (
              <Link href={`${basePath}/${f.teamId}`} className="block rounded-xl">
                {contenido}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
