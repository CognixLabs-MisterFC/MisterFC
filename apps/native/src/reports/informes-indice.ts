import type { TeamGridHeader } from '@misterfc/core';
import type { GridKind } from './cuadriculas-equipo';

/**
 * Índice «Informes» de la app (punto 11 de la ronda de pruebas, 18-12-2026): los
 * informes de la web también en la pantalla Informes, con todos los equipos que ve
 * cada usuario. Como en la web (`/informes`): primero se elige el INFORME y dentro el
 * equipo. Asistencia y minutos solo si hay algún equipo que abrir; el de desarrollo,
 * siempre (lo que enseñe depende de la campaña, y eso lo dice su pantalla).
 *
 * Área-neutral: lo montan el cuerpo técnico y la dirección. Lo de aquí es lo PURO
 * (qué entradas y a dónde lleva cada una); quién ve qué equipo lo decide core
 * (`listReportTeamsFromClient`, el mismo scope que deja abrir las cuadrículas).
 */
export type ReportsArea = 'staff' | 'direction';

export type ReportsIndexEntry =
  | { key: GridKind; href: { pathname: string; params: { kind: GridKind } } }
  | { key: 'desarrollo'; href: { pathname: string } };

/**
 * Informes de desarrollo de cada área: el entrenador, el estado de la campaña en SUS
 * equipos (`informes-desarrollo`, la pantalla que era «Informes»); la dirección, el
 * progreso de la campaña en todo el club (`pendientes-informes`, la de su inicio).
 */
const DEVELOPMENT_ROUTE: Record<ReportsArea, string> = {
  staff: '/staff/informes-desarrollo',
  direction: '/direction/pendientes-informes',
};

export function reportsIndexEntries(area: ReportsArea, teamCount: number): ReportsIndexEntry[] {
  const grids: ReportsIndexEntry[] =
    teamCount > 0
      ? (['asistencia', 'minutos'] as const).map((kind) => ({
          key: kind,
          href: { pathname: `/${area}/informes-equipos`, params: { kind } },
        }))
      : [];
  return [...grids, { key: 'desarrollo', href: { pathname: DEVELOPMENT_ROUTE[area] } }];
}

/** La cuadrícula de un equipo del listado, en la ruta de su área. */
export function teamGridHref(area: ReportsArea, team: TeamGridHeader, kind: GridKind) {
  return {
    pathname: `/${area}/cuadricula`,
    params: { teamId: team.id, name: team.name, color: '', kind },
  };
}
