'use client';

/**
 * Competición — las cuatro pestañas de la pantalla de un equipo (decisión de Jose,
 * 20-12-2026). SOLO coloca en cada pestaña lo que el servidor ya renderizó; no lleva
 * datos ni lógica. Como en la ficha del jugador, la pestaña se guarda en la URL
 * (?tab=) para que recargar o compartir el enlace abra la misma; el servidor siembra
 * la inicial, así que no hay salto.
 */

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { pestanaDeCompeticion, type PestanaDeCompeticion } from '@misterfc/core';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function PestanasCompeticion({
  inicial,
  etiquetas,
  clasificacion,
  calendario,
  resultados,
  sanciones,
}: {
  inicial: PestanaDeCompeticion;
  etiquetas: Record<PestanaDeCompeticion, string>;
  clasificacion: React.ReactNode;
  calendario: React.ReactNode;
  resultados: React.ReactNode;
  sanciones: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pestana, setPestana] = useState<PestanaDeCompeticion>(inicial);

  function cambiar(valor: string) {
    const nueva = pestanaDeCompeticion(valor);
    setPestana(nueva);
    const np = new URLSearchParams(params);
    np.set('tab', nueva);
    // replace (sin scroll) para no apilar historial ni saltar arriba.
    router.replace(`${pathname}?${np.toString()}`, { scroll: false });
  }

  const contenido: Record<PestanaDeCompeticion, React.ReactNode> = {
    clasificacion,
    calendario,
    resultados,
    sanciones,
  };

  return (
    <Tabs value={pestana} onValueChange={cambiar} className="gap-4">
      <TabsList className="w-full">
        {(Object.keys(contenido) as PestanaDeCompeticion[]).map((p) => (
          <TabsTrigger key={p} value={p} className="px-1 text-xs sm:px-2 sm:text-sm">
            {etiquetas[p]}
          </TabsTrigger>
        ))}
      </TabsList>
      {(Object.keys(contenido) as PestanaDeCompeticion[]).map((p) => (
        <TabsContent key={p} value={p}>
          {contenido[p]}
        </TabsContent>
      ))}
    </Tabs>
  );
}
