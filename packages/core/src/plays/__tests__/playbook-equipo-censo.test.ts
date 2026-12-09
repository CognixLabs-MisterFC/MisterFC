import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CENSO del Playbook del equipo (vista staff), 09-12-2026, decisiones de Jose:
 *   1. El NOMBRE de cada jugada del equipo abre la jugada (antes era texto muerto).
 *   2. …y la abre CON el equipo (`?equipo=`), para que Editar enseñe la seña de ESE
 *      equipo junto al tipo (la seña es de `team_plays`, no de la jugada).
 *   3. Filtro «Todas / Córner / Falta / Saque de banda / Saque de centro»: las
 *      opciones salen de `STRATEGY_TYPES` (un filtro con menos tipos esconde
 *      jugadas) y la página filtra con `filterByStrategyType` (testada aparte).
 *
 * Lee el fuente porque `apps/web` no tiene runner (patrón `accept-bloques-censo`).
 * Los comentarios se quitan antes de comprobar: citar el enlace no cuenta.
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

const DIR = join(repoRoot(), 'apps/web/src/app/[locale]/(authenticated)/equipos/[teamId]/jugadas');
const codigo = (rel: string) =>
  readFileSync(join(DIR, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const MANAGER = codigo('_components/team-playbook-manager.tsx');
const FILTRO = codigo('_components/strategy-filter.tsx');
const PAGINA = codigo('page.tsx');
const EDITAR = codigo('../../../jugadas/[id]/editar/page.tsx');
const EDITOR = codigo('../../../jugadas/_components/play-editor.tsx');

/** El bloque de la lista de jugadas DEL EQUIPO: de `selected.map(` a `addable`. */
const LISTA_EQUIPO = (() => {
  const i = MANAGER.indexOf('selected.map(');
  const j = MANAGER.indexOf('addable.map(', i);
  return i >= 0 && j > i ? MANAGER.slice(i, j) : '';
})();

describe('Playbook del equipo', () => {
  it('control positivo: encuentra la lista de jugadas del equipo', () => {
    expect(LISTA_EQUIPO).toContain("tJ('untitled')");
  });

  it('1 · el nombre es un enlace a la jugada', () => {
    expect(LISTA_EQUIPO).toMatch(
      /<Link\s+href=\{`\/jugadas\/\$\{p\.play_id\}\/editar[^`]*`\}[\s\S]*?\{p\.name \?\? tJ\('untitled'\)\}\s*<\/Link>/,
    );
  });

  it('2 · el enlace lleva el equipo, y Editar pinta la seña de ese equipo', () => {
    expect(LISTA_EQUIPO).toContain('/editar?equipo=${teamId}');
    expect(EDITAR).toMatch(/loadTeamPlaySignal\(ctx\.activeClub\.club\.id, equipo, play\.id\)/);
    expect(EDITAR).toContain('<TeamSignalField');
    expect(EDITOR).toMatch(/\{teamSignal\}\s*<\/section>/);
  });

  it('3 · el filtro ofrece «Todas» y TODOS los tipos del catálogo', () => {
    expect(FILTRO).toContain("t('all')");
    expect(FILTRO).toContain('STRATEGY_TYPES.map(');
  });

  it('3 · la página filtra con filterByStrategyType y le pasa el filtro a la lista', () => {
    expect(PAGINA).toMatch(/filterByStrategyType\(await loadTeamSelectedPlays\(teamId\), tipo\)/);
    expect(PAGINA).toContain('<StrategyFilter');
  });
});
