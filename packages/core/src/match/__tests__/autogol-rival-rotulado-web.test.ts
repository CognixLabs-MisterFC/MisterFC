import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Punto 6, decisión de Jose del 19-12-2026: «Sí, que la web rotule el autogol del
 * rival.» Sin esto, un gol nuestro metido por uno del rival en su puerta (mig
 * 20261134000000) salía en la web como «Gol» a secas o con un «—» de jugador.
 *
 * El acta de las familias (`directos/[eventId]`) ya lo rotula por core (`detail.ts`,
 * con su test en b2-match-detail). Aquí se vigilan las otras TRES superficies que
 * pintan filas del partido con su actor — las que salen del censo de ficheros de la
 * web que traducen `event.*` (el quinto, `quick-entry-client.tsx`, es la paleta de
 * alta y no pinta filas) —, y que lo hagan con la regla de core, no con una copia.
 *
 * La web no tiene tests propios: se lee su CÓDIGO FUENTE, sin comentarios (un
 * comentario que nombre la función no puede hacer pasar el aserto).
 */

const RAIZ = join(__dirname, '..', '..', '..', '..', '..');
const sinComentarios = (src: string) => src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const leer = (ruta: string) => sinComentarios(readFileSync(join(RAIZ, ruta), 'utf8'));

const DIRECTO = 'apps/web/src/app/[locale]/(authenticated)/convocatorias/[eventId]/directo';
const SUPERFICIES = [
  `${DIRECTO}/_components/timeline-editor.tsx`,
  `${DIRECTO}/_components/live-capture-client.tsx`,
  'apps/web/src/components/match/match-timeline.tsx',
];

describe('la web rotula el autogol del rival', () => {
  it.each(SUPERFICIES)('%s lo reconoce con core y lo rotula «En propia · #dorsal»', (ruta) => {
    const src = leer(ruta);
    expect(src).toMatch(/isRivalOwnGoal\(\{/);
    expect(src).toMatch(/t\('own_goal'\)\}? · \$?\{?rivalActorLabel\((e|ev)\.rivalDorsal\)/);
  });

  // La lista en vivo del entrenador lee SOLO filas propias: sin pedir el dorsal en el
  // select, `isRivalOwnGoal` recibiría siempre `undefined` y no reconocería ninguna.
  it('la lista en vivo pide el dorsal en su lectura de filas propias', () => {
    const src = leer(`${DIRECTO}/queries.ts`);
    expect(src).toMatch(/`id, type, player_id, rival_dorsal, clock_seconds/);
    expect(src).toContain('rivalDorsal: r.rival_dorsal,');
  });
});
