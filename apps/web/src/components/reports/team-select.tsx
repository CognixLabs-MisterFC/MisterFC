'use client';

/**
 * Selector de equipo de los informes en cuadrícula (decisión de Jose, 10-12-2026:
 * «dentro eliges el equipo con un selector que cambia lo que ves sin salir de la
 * pantalla»). Cambia `?equipo=` y conserva el rango que se estaba mirando.
 */

import { useTransition } from 'react';
import { useSearchParams } from 'next/navigation';
import { usePathname, useRouter } from '@/i18n/navigation';

export function TeamSelect({
  teams,
  current,
  label,
}: {
  teams: ReadonlyArray<{ id: string; name: string }>;
  current: string;
  label: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={current}
        disabled={pending}
        onChange={(e) => {
          const next = new URLSearchParams(searchParams.toString());
          next.set('equipo', e.target.value);
          startTransition(() => {
            router.replace(`${pathname}?${next.toString()}`);
          });
        }}
        className="rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring"
      >
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}
