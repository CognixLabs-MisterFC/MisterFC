import { getTranslations } from 'next-intl/server';
import type { Signo } from '@misterfc/core';
import { cn } from '@/lib/utils';

const COLOR: Record<Signo, string> = {
  G: 'bg-emerald-600 text-white',
  E: 'bg-amber-500 text-white',
  P: 'bg-red-600 text-white',
};

/** La letra del resultado (ganado / empatado / perdido) en su color. */
export async function SignoResultado({ signo }: { signo: Signo }) {
  const t = await getTranslations('competicion.signo');
  return (
    <span
      className={cn(
        'inline-flex size-6 items-center justify-center rounded-md text-xs font-bold',
        COLOR[signo],
      )}
      title={t(`${signo}.label`)}
    >
      {t(`${signo}.short`)}
    </span>
  );
}
