import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CENSO del import de jugadores por CSV (`/plantilla/importar`).
 *
 * QUÉ SE PROTEGE. Decisión de Jose, 10-12-2026: la PÁGINA y la ACCIÓN del import
 * dicen lo mismo sobre quién importa. Antes no: la acción tenía su propia lista
 * escrita a mano, anterior al rol director, y dejaba fuera al director (que veía
 * el asistente y al importar recibía «No tienes permisos») y dentro al
 * coordinador (al que la página echa desde C-2b).
 *
 * Las dos tienen que preguntar a `IMPORT_PLAYERS_ROLES` de core, y ninguna puede
 * volver a comparar el rol con un literal: es la forma en que se coló el olvido.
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

const DIR = 'apps/web/src/app/[locale]/(authenticated)/plantilla/importar';
const FICHEROS = {
  pagina: `${DIR}/page.tsx`,
  accion: `${DIR}/actions.ts`,
} as const;

/** Sin comentarios: que un comentario que cite la lista no cuente como uso. */
function codigo(ruta: string): string {
  return readFileSync(join(repoRoot(), ruta), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

describe('importar jugadores · página y acción con la misma lista de roles', () => {
  for (const [que, ruta] of Object.entries(FICHEROS)) {
    const src = codigo(ruta);

    it(`${que}: el corte es IMPORT_PLAYERS_ROLES.includes(role)`, () => {
      expect(src).toContain('IMPORT_PLAYERS_ROLES.includes(role)');
    });

    // Las dos formas en que se escribió el corte a mano: la lista de `!==` de la
    // acción y el `=== 'coordinador'` de la página. Otras comparaciones con `===`
    // (p. ej. `canInvite` en la página: quién INVITA, no quién importa) no son
    // este corte y no se prohíben.
    it(`${que}: ninguna lista de roles a mano ni corte propio del coordinador`, () => {
      // Control positivo: el fichero lee el rol del club activo; si el corte de
      // texto no lo encuentra, el aserto de ausencia no estaría mirando nada.
      expect(src).toContain('ctx.activeClub.role');
      expect(src).not.toMatch(/role\s*!==\s*'/);
      expect(src).not.toMatch(/role\s*===\s*'coordinador'/);
    });
  }
});
