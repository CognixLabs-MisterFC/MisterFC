/**
 * Cuadrícula de un informe por equipo: jugadores en filas, fechas en columnas, y
 * la primera columna tras el nombre es el TOTAL. Las celdas llegan ya resueltas
 * (texto o icono): este componente solo pinta.
 */

import type { ReactNode } from 'react';
import { formatPlayerName } from '@misterfc/core';
import { Link } from '@/i18n/navigation';

/** `href`: la cabecera enlaza (en la temporada, cada mes abre su detalle por días). */
export type TeamGridTableColumn = { key: string; label: string; title?: string; href?: string };
export type TeamGridTableRow = {
  key: string;
  dorsal: number | null;
  firstName: string;
  lastName: string | null;
  total: string;
  cells: ReactNode[];
};

type Props = {
  headers: { dorsal: string; player: string; total: string };
  columns: TeamGridTableColumn[];
  rows: TeamGridTableRow[];
};

export function TeamGridTable({ headers, columns, rows }: Props) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="sticky left-0 z-10 bg-card px-3 py-2 font-medium">{headers.player}</th>
            <th className="px-3 py-2 text-right font-medium">{headers.total}</th>
            {columns.map((c) => (
              <th
                key={c.key}
                className="px-2 py-2 text-center font-medium tabular-nums"
                title={c.title}
              >
                {c.href ? (
                  <Link href={c.href} className="underline-offset-2 hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-border/50 last:border-0">
              <td className="sticky left-0 z-10 whitespace-nowrap bg-card px-3 py-2 font-medium">
                <span className="mr-2 tabular-nums text-muted-foreground">
                  {r.dorsal != null ? `${headers.dorsal}${r.dorsal}` : ''}
                </span>
                {formatPlayerName(r.firstName, r.lastName)}
              </td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.total}</td>
              {r.cells.map((cell, i) => (
                <td key={columns[i]?.key ?? i} className="px-2 py-2 text-center tabular-nums">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
