import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CENSO de la cabecera web del club (`ActiveClubSwitcher`).
 *
 * QUÉ SE PROTEGE. Decisión de Jose, 09-12-2026: con UN solo club la cabecera es
 * escudo + nombre, SIN la etiqueta «Club activo» —no hay nada que elegir—; con
 * varios, el desplegable como estaba (la etiqueta como título del menú y el texto
 * de ayuda en el botón). Antes era al revés: la etiqueta solo la veía quien tenía
 * un club.
 *
 * POR QUÉ UN CENSO QUE LEE EL FICHERO, y no un render: `apps/web` no tiene runner
 * de tests (mismo argumento que `accept-bloques-censo.test.ts`). Las dos ramas se
 * cortan por sus marcas en el fuente; si el corte no las encuentra, el control
 * positivo de abajo se pone rojo antes de que los asertos de ausencia puedan pasar
 * en verde sin mirar nada.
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

const RUTA = 'apps/web/src/components/shell/active-club-switcher.tsx';
const FUENTE = readFileSync(join(repoRoot(), RUTA), 'utf8');

/** Sin comentarios: que un comentario que CITE la etiqueta no cuente como uso. */
const CODIGO = FUENTE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const MARCA_UN_CLUB = 'if (clubs.length === 1) {';
const MARCA_VARIOS = '<DropdownMenu>';

const iUno = CODIGO.indexOf(MARCA_UN_CLUB);
const iVarios = CODIGO.indexOf(MARCA_VARIOS);
const RAMA_UN_CLUB = iUno >= 0 && iVarios > iUno ? CODIGO.slice(iUno, iVarios) : '';
const RAMA_VARIOS = iVarios >= 0 ? CODIGO.slice(iVarios) : '';

describe('cabecera del club activo (web)', () => {
  it('control positivo: encuentra las DOS ramas, y la de un club pinta escudo y nombre', () => {
    expect(RAMA_UN_CLUB).not.toBe('');
    expect(RAMA_VARIOS).not.toBe('');
    expect(RAMA_UN_CLUB).toContain('<ClubLogo');
    expect(RAMA_UN_CLUB).toContain('{active.club.name}');
  });

  it('con UN club no se pinta la etiqueta «Club activo»', () => {
    expect(RAMA_UN_CLUB).not.toContain('labels.label');
  });

  it('con VARIOS, el desplegable sigue con su título y su ayuda', () => {
    expect(RAMA_VARIOS).toMatch(/<DropdownMenuLabel>\s*\{labels\.label\}\s*<\/DropdownMenuLabel>/);
    expect(RAMA_VARIOS).toContain('aria-label={labels.switch_help}');
  });
});
