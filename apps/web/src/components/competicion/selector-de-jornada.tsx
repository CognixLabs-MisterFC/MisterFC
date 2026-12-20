'use client';

/**
 * Competición · Resultados — una jornada a la vista y un selector para saltar de una a
 * otra sin scroll: flechas ‹ › y la tira de números. Abre en la jornada que siembra el
 * servidor (`?jornada=` si es válida; si no, la más reciente jugada). La jornada elegida
 * se guarda en la URL, como la pestaña.
 */

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type JornadaRenderizada = { jornada: number; contenido: React.ReactNode };

export function SelectorDeJornada({
  jornadas,
  inicial,
}: {
  /** En orden de jornada, sin repetidas. */
  jornadas: JornadaRenderizada[];
  inicial: number;
}) {
  const t = useTranslations('competicion.team');
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [actual, setActual] = useState(inicial);

  const indice = jornadas.findIndex((j) => j.jornada === actual);
  const visible = jornadas[indice];

  function ir(jornada: number) {
    setActual(jornada);
    const np = new URLSearchParams(params);
    np.set('jornada', String(jornada));
    router.replace(`${pathname}?${np.toString()}`, { scroll: false });
  }

  const anterior = indice > 0 ? jornadas[indice - 1] : undefined;
  const siguiente = indice >= 0 && indice < jornadas.length - 1 ? jornadas[indice + 1] : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="icon"
          disabled={!anterior}
          onClick={() => anterior && ir(anterior.jornada)}
          aria-label={t('previous_round')}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <h3 className="text-base font-semibold">{t('round', { n: actual })}</h3>
        <Button
          variant="outline"
          size="icon"
          disabled={!siguiente}
          onClick={() => siguiente && ir(siguiente.jornada)}
          aria-label={t('next_round')}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <nav aria-label={t('rounds_nav')} className="flex flex-wrap justify-center gap-1">
        {jornadas.map((j) => (
          <button
            key={j.jornada}
            type="button"
            onClick={() => ir(j.jornada)}
            aria-current={j.jornada === actual ? 'true' : undefined}
            aria-label={t('round', { n: j.jornada })}
            className={cn(
              'size-8 rounded-md text-sm tabular-nums transition-colors hover:bg-muted',
              j.jornada === actual &&
                'bg-misterfc-green font-semibold text-white hover:bg-misterfc-green',
            )}
          >
            {j.jornada}
          </button>
        ))}
      </nav>
      {visible?.contenido}
    </div>
  );
}
