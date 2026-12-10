import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CENSO del cambio de temporada en la web (`/equipos`, `/equipos/reasignacion`,
 * `/equipos/finalizar`).
 *
 * QUÉ SE PROTEGE. Decisión de Jose, 10-12-2026: el director hace el cambio de
 * temporada (abrir, colocar, quitar y finalizar). Antes las tres pantallas
 * comparaban el rol con `'admin_club'` a mano, una lista anterior al rol
 * director: el director no veía los botones y las páginas le echaban.
 *
 * Las tres tienen que preguntar a `SEASON_ROLLOVER_ROLES` de core —el mismo corte
 * que hacen las cuatro funciones de la base (migración 20261131000000)— y ninguna
 * puede volver a comparar el rol con `'admin_club'`.
 *
 * POR QUÉ UN CENSO QUE LEE EL FICHERO: `apps/web` no tiene runner de tests.
 */
function repoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    if (existsSync(join(dir, 'apps/web/vercel.json'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`no encuentro la raíz del repo subiendo desde ${process.cwd()}`);
}

const DIR = 'apps/web/src/app/[locale]/(authenticated)/equipos';

/** Sin comentarios (también los `{/* *\/}` de JSX): que citar el corte no cuente. */
function codigo(ruta: string): string {
  return readFileSync(join(repoRoot(), DIR, ruta), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

const NINGUN_ADMIN_A_MANO = /role\s*[!=]==\s*'admin_club'/;

describe('cambio de temporada · las pantallas usan SEASON_ROLLOVER_ROLES', () => {
  for (const ruta of ['finalizar/page.tsx', 'reasignacion/page.tsx']) {
    it(`${ruta}: echa con SEASON_ROLLOVER_ROLES y no con 'admin_club' a mano`, () => {
      const src = codigo(ruta);
      expect(src).toContain(
        'if (!SEASON_ROLLOVER_ROLES.includes(ctx.activeClub.role)) redirect(`/${locale}/equipos`);',
      );
      expect(src).not.toMatch(NINGUN_ADMIN_A_MANO);
    });
  }

  describe('page.tsx (listado de equipos): los tres accesos', () => {
    const src = codigo('page.tsx');

    it('el permiso sale de SEASON_ROLLOVER_ROLES', () => {
      expect(src).toContain(
        'const canRollover = SEASON_ROLLOVER_ROLES.includes(ctx.activeClub.role);',
      );
      expect(src).not.toMatch(NINGUN_ADMIN_A_MANO);
    });

    it('abrir temporada: el botón va tras canRollover', () => {
      expect(src).toMatch(/\{canRollover && !clubUpcomingSeason && \(\s*<OpenSeasonButton\b/);
    });

    it('finalizar: el enlace va tras canRollover', () => {
      expect(src).toMatch(
        /\{canRollover && clubUpcomingSeason && \(\s*<Button asChild[^>]*>\s*<Link href="\/equipos\/finalizar">/,
      );
    });

    it('reasignar: el enlace va tras canRollover', () => {
      expect(src).toMatch(
        /\{canRollover && \(\s*<Button asChild[^>]*>\s*<Link href="\/equipos\/reasignacion">/,
      );
    });
  });
});
