/**
 * 09-12-2026 — Filtro del Playbook del equipo por tipo de estrategia (decisión de
 * Jose): «Todas» + los CUATRO tipos de `STRATEGY_TYPES`. Las opciones salen del
 * catálogo de core, no de una lista a mano: un filtro con menos tipos esconde
 * jugadas. El tipo vive en la URL (`?tipo=`), como el filtro de estado del banco,
 * y se conserva la búsqueda de «añadir» (`?q=`).
 */
import { getTranslations } from 'next-intl/server';
import { STRATEGY_TYPES, type StrategyType } from '@misterfc/core';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

export async function StrategyFilter({
  teamId,
  current,
  search,
}: {
  teamId: string;
  current: StrategyType | null;
  search: string;
}) {
  const t = await getTranslations('playbook_equipo.filter');
  const tStrategy = await getTranslations('jugadas.strategy');

  const href = (tipo: StrategyType | null) => {
    const qs = new URLSearchParams();
    if (tipo) qs.set('tipo', tipo);
    if (search) qs.set('q', search);
    const s = qs.toString();
    return `/equipos/${teamId}/jugadas${s ? `?${s}` : ''}`;
  };

  const opciones: { tipo: StrategyType | null; label: string }[] = [
    { tipo: null, label: t('all') },
    ...STRATEGY_TYPES.map((tipo) => ({ tipo, label: tStrategy(tipo) })),
  ];

  return (
    <nav aria-label={t('label')} className="flex flex-wrap gap-2 pt-2">
      {opciones.map(({ tipo, label }) => {
        const activo = tipo === current;
        return (
          <Link
            key={tipo ?? 'todas'}
            href={href(tipo)}
            aria-current={activo ? 'page' : undefined}
            className={cn(
              'rounded-full border px-3 py-1 text-xs transition',
              activo
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border text-muted-foreground hover:bg-muted',
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
