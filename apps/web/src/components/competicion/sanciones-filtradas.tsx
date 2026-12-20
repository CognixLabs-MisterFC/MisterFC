'use client';

/**
 * Competición · Sanciones — la lista con dos filtros: por jornada y por persona
 * (jugadores, entrenadores y delegados, con su tipo al lado). Si ninguna sanción trae
 * jornada, el filtro por jornada NO se enseña (decisión de Jose, 20-12-2026). Las
 * opciones y el filtrado salen de core; aquí solo se elige y se pinta lo que el
 * servidor ya renderizó para cada sanción.
 */

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  filtrarSanciones,
  opcionesDeSanciones,
  type FiltroDeSanciones,
  type SancionDeGrupo,
} from '@misterfc/core';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** El valor de «Todas» en los desplegables (radix no admite un valor vacío). */
const TODAS = 'todas';

export function SancionesFiltradas({
  sanciones,
  filas,
}: {
  sanciones: SancionDeGrupo[];
  /** La fila ya renderizada de cada sanción, por su id. */
  filas: Record<string, React.ReactNode>;
}) {
  const t = useTranslations('competicion');
  const [filtro, setFiltro] = useState<FiltroDeSanciones>({ jornada: null, persona: null });
  const opciones = opcionesDeSanciones(sanciones);
  const visibles = filtrarSanciones(sanciones, filtro);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {opciones.jornadas.length > 0 && (
          <Select
            value={filtro.jornada === null ? TODAS : String(filtro.jornada)}
            onValueChange={(v) => setFiltro({ ...filtro, jornada: v === TODAS ? null : Number(v) })}
          >
            <SelectTrigger aria-label={t('team.filter_round')} className="min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>{t('team.all_rounds')}</SelectItem>
              {opciones.jornadas.map((j) => (
                <SelectItem key={j} value={String(j)}>
                  {t('team.round', { n: j })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select
          value={filtro.persona ?? TODAS}
          onValueChange={(v) => setFiltro({ ...filtro, persona: v === TODAS ? null : v })}
        >
          <SelectTrigger aria-label={t('team.filter_person')} className="min-w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODAS}>{t('team.all_people')}</SelectItem>
            {opciones.personas.map((p) => (
              <SelectItem key={p.clave} value={p.clave}>
                {p.nombre}
                <span className="text-muted-foreground">
                  {' · '}
                  {t(`person_kind.${tipoDePersona(p.tipo)}`)}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {visibles.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('team.no_sanctions_filtered')}</p>
      ) : (
        <ul className="flex flex-col divide-y">{visibles.map((s) => filas[s.id])}</ul>
      )}
    </div>
  );
}

/** El tipo de persona tal como lo traducen los textos; lo que no se reconoce, jugador. */
function tipoDePersona(kind: string): 'jugador' | 'entrenador' | 'delegado' {
  return kind === 'entrenador' || kind === 'delegado' ? kind : 'jugador';
}
