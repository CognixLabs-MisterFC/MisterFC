import type { LineupLocation, PositionAssignment } from '@misterfc/core';

/**
 * Lo PURO de cada fila de la convocatoria del staff (D: puntos 5 y 2 de la ronda de
 * pruebas, 18-12-2026).
 *
 * 5 · Con «convocado = plantilla − descartados» todos salen convocados, y la lista no
 * decía quién es titular y quién suplente. Sale de la alineación del partido (la
 * oficial; si no hay, la primera, como la abre el editor): `field` = titular, `bench`
 * = suplente. Quien no está en ella no lleva etiqueta.
 *
 * 2 · «3 de 4», como en la web: entrenos de lunes a viernes de la semana del partido
 * (`weeklyTraining` de core, que la app tiraba). Sin entrenos esa semana, nada.
 */
export type LineupRole = 'starter' | 'substitute';

export function lineupRoleByPlayer(
  positions: readonly Pick<PositionAssignment, 'playerId' | 'location'>[],
): Record<string, LineupRole> {
  const out: Record<string, LineupRole> = {};
  for (const p of positions) {
    const loc: LineupLocation = p.location;
    out[p.playerId] = loc === 'field' ? 'starter' : 'substitute';
  }
  return out;
}

export type WeeklyTraining = {
  totalTrainings: number;
  byPlayer: Record<string, { attended: number; total: number }>;
};

export function weekTrainingFor(
  weekly: WeeklyTraining | null | undefined,
  playerId: string,
): { attended: number; total: number } | null {
  if (!weekly || weekly.totalTrainings <= 0) return null;
  const mine = weekly.byPlayer[playerId];
  return { attended: mine?.attended ?? 0, total: mine?.total ?? weekly.totalTrainings };
}
