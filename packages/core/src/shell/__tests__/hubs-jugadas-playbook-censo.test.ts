import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CENSO de dónde viven «Jugadas» y «Playbook» en los hubs de la web.
 *
 * Decisión de Jose, 09-12-2026: «Jugadas» (banco del club, /jugadas) sale del hub
 * Partidos y vuelve a Entrenamientos; en su hueco de Partidos entra «Playbook», que
 * lleva al playbook DEL EQUIPO por /partidos/playbook (1 equipo → directo; varios →
 * selector). Ya se movió una vez en sentido contrario (E-9) sin que nada lo notara.
 *
 * Lee el fuente porque `apps/web` no tiene runner (mismo patrón que
 * `accept-bloques-censo.test.ts`). Cada hub se corta por su `key:` y su `children`.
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

const ROOT = repoRoot();
const NAV = readFileSync(join(ROOT, 'apps/web/src/components/shell/nav-config.ts'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*$/gm, '');

/** Las claves de los hijos de un hub, en orden. */
function hijos(hub: string): string[] {
  const i = NAV.indexOf(`key: '${hub}',`);
  if (i < 0) return [];
  const desde = NAV.indexOf('children: [', i);
  const hasta = NAV.indexOf('],', desde);
  if (desde < 0 || hasta < 0) return [];
  return [...NAV.slice(desde, hasta).matchAll(/\{\s*key: '(\w+)'/g)].map((m) => m[1] as string);
}

const PAGE = join(ROOT, 'apps/web/src/app/[locale]/(authenticated)/partidos/playbook/page.tsx');

describe('hubs: «Jugadas» en Entrenamientos y «Playbook» en Partidos', () => {
  it('control positivo: encuentra los hijos de los dos hubs', () => {
    expect(hijos('entrenamientos')).toContain('sesiones');
    expect(hijos('partidos')).toContain('convocatorias');
  });

  it('«Jugadas» está en Entrenamientos y NO en Partidos', () => {
    expect(hijos('entrenamientos')).toContain('jugadas');
    expect(hijos('partidos')).not.toContain('jugadas');
  });

  it('«Playbook» ocupa en Partidos el hueco de «Jugadas» (entre formaciones y estadísticas)', () => {
    const p = hijos('partidos');
    expect(p.indexOf('playbook_equipo')).toBe(p.indexOf('formaciones') + 1);
    expect(p.indexOf('estadisticas_equipo')).toBe(p.indexOf('playbook_equipo') + 1);
    expect(NAV).toMatch(/key: 'playbook_equipo', href: '\/partidos\/playbook'/);
  });

  it('la entrada existe y lleva al playbook del equipo', () => {
    expect(existsSync(PAGE)).toBe(true);
    const fuente = readFileSync(PAGE, 'utf8');
    expect(fuente).toContain('/equipos/${teams[0]!.id}/jugadas');
    expect(fuente).toContain('/equipos/${team.id}/jugadas');
  });
});
