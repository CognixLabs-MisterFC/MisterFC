import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * LA PALETA DEL DIRECTO: DOS COLUMNAS, PROPIO – RIVAL, y dónde está cada cosa es una
 * DECISIÓN DE JOSE, no un accidente.
 *
 * Punto 6 de la ronda de pruebas (18-12-2026): «En directo, Registrar evento: en el
 * mismo hueco, en vertical Propio – Rival, con los eventos en este orden de arriba
 * abajo: Cambio, Gol, Amarilla, Roja, Penalti, En propia, Córner, Falta, Fuera de
 * juego.» Decisión: «Quita “Cambio” de la columna Rival. Y sí al autogol del rival
 * que nos suma: modélalo.» Y el 19-12-2026: la falta y el fuera de juego del rival en
 * UN toque, sin dorsal; dorsal en todo lo demás; «Añadir evento» se queda abajo para
 * la asistencia y el tiro.
 *
 * Esto sustituye a la paleta de «dos pisos» que vigilaba este mismo fichero (seis
 * chips arriba; falta, córner y fuera de juego en el formulario porque no cabían en
 * un móvil de 360). Este test decía que esa decisión no era una ley, solo que si
 * cambiaba se tenía que TOMAR, y no colarse: la tomó Jose, y aquí queda la nueva.
 *
 * Se mira el CÓDIGO FUENTE y no el render: en esta app las pantallas no se renderizan
 * en los tests (decisión documentada en `player-contact/tutor-rows.ts`). Y se mira SIN
 * COMENTARIOS: un comentario que nombre un tipo no puede hacer pasar un aserto.
 */

const RAIZ = join(__dirname, '..', '..');
const sinComentarios = (src: string) => src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const leer = (ruta: string) => sinComentarios(readFileSync(join(RAIZ, ruta), 'utf8'));

const PALETA = 'src/directo/quick-entry.tsx';
const CONTROL = 'src/screens/staff/directo.tsx';

/** Las filas de la tabla, tal y como las declara la paleta. */
function filas(): { cell: string; rival: boolean }[] {
  const bloque = leer(PALETA).match(/const ROWS[\s\S]*?\n\];/)?.[0] ?? '';
  return [...bloque.matchAll(/cell: '(\w+)', rival: (true|false)/g)].map((m) => ({
    cell: m[1]!,
    rival: m[2] === 'true',
  }));
}

describe('la tabla: nueve filas, en el orden de Jose', () => {
  it('Cambio, Gol, Amarilla, Roja, Penalti, En propia, Córner, Falta, Fuera de juego', () => {
    expect(filas().map((f) => f.cell)).toEqual([
      'sub',
      'goal',
      'yellow_card',
      'red_card',
      'penalty',
      'own_goal',
      'corner',
      'foul',
      'offside',
    ]);
  });

  it('«Cambio» NO está en la columna Rival; todo lo demás sí', () => {
    const sinRival = filas()
      .filter((f) => !f.rival)
      .map((f) => f.cell);
    expect(sinRival).toEqual(['sub']);
  });

  it('las dos columnas se llaman Propio y Rival', () => {
    const src = leer(PALETA);
    expect(src).toContain("t('directo_entry.col_own')");
    expect(src).toContain("t('directo.event.rival')");
  });
});

describe('lo que registra cada casilla', () => {
  // ANCLA POSITIVA: si el fichero se moviera o la paleta se renombrara, los asertos de
  // ausencia de abajo pasarían por el motivo equivocado.
  it('la paleta registra las catorce entradas de la tabla', () => {
    const src = leer(PALETA);
    for (const kind of [
      'player_goal',
      'card',
      'substitution',
      'rival_goal',
      'own_goal',
      'penalty',
      'rival_card',
      'rival_penalty',
      'rival_own_goal',
      'corner',
      'foul_committed',
      'rival_foul',
      'offside',
      'rival_offside',
    ])
      expect(src, kind).toContain(`kind: '${kind}'`);
  });

  /**
   * Decisión del 19-12: «Una falta pasa cada dos minutos y nadie va a buscar el dorsal
   * en mitad del partido.» La falta y el fuera de juego del rival, y los dos córners,
   * se registran en el MISMO toque de la casilla: viven en `oneTap`, y en ningún otro
   * sitio.
   */
  it('córner, falta del rival y fuera de juego del rival: UN toque, sin dorsal', () => {
    const src = leer(PALETA);
    const oneTap = src.match(/function oneTap[\s\S]*?\n\}/)?.[0] ?? '';
    for (const kind of ['corner', 'rival_foul', 'rival_offside']) {
      expect(oneTap, kind).toContain(`kind: '${kind}'`);
      expect(src.split(`kind: '${kind}'`), kind).toHaveLength(2);
    }
  });

  /**
   * El penalti no se puede registrar sin resultado: `isMatchGoal` cuenta un penalti
   * SOLO si está marcado. Contar las ocurrencias, y no solo buscar la buena, es lo que
   * da dientes: una mutación que registrara ya en el toque del jugador, dejando el
   * paso del resultado muerto en el fichero, pasaba en VERDE con «existe el paso».
   */
  it('el penalti, propio y rival, se registra en UN solo sitio: el del resultado', () => {
    const src = leer(PALETA);
    expect(src).toContain('PENALTY_OUTCOMES');
    expect(src.match(/kind: 'penalty'/g) ?? []).toHaveLength(1);
    expect(src.match(/kind: 'rival_penalty'/g) ?? []).toHaveLength(1);
    expect(src).toMatch(/kind: 'penalty', playerId: penaltyPlayer, outcome: o/);
    expect(src).toMatch(/kind: 'rival_penalty', dorsal: dorsalValido, outcome: o/);
  });

  it.each(['assist', 'shot'])('«%s» NO está en la tabla: vive en «Añadir evento»', (tipo) => {
    expect(leer(PALETA)).not.toContain(`'${tipo}'`);
  });
});

describe('«Añadir evento»: el formulario completo, debajo', () => {
  it('la paleta ofrece abrirlo', () => {
    expect(leer(PALETA)).toContain('onMore');
  });

  /**
   * Y el control lo abre EN EL MINUTO DEL RELOJ. Antes, ese formulario solo se
   * alcanzaba tocando un evento ya apuntado: en un partido sin nada en el acta no
   * había forma de llegar a él («no salen faltas ni penaltis», Jose probando el APK).
   */
  it('el control lo abre en el minuto actual', () => {
    expect(leer(CONTROL)).toMatch(/onMore=\{\(\) => \{[\s\S]*?setAdding\(minute\);/);
  });
});

describe('el marcador del entrenador cuenta los penaltis', () => {
  /**
   * El marcador de esta pantalla se RE-DERIVA con `computeScore` sobre las filas del
   * servidor más las de la cola, y `computeScore` necesita el `outcome` para saber si
   * un penalti fue gol: 1-0 en el móvil del padre y 0-0 en el del entrenador, si no.
   */
  it('las filas de la cola llevan el resultado del penalti', () => {
    expect(leer(CONTROL)).toContain('outcome: r.metadata.outcome');
  });
});

describe('la cola rotula como el acta', () => {
  /**
   * Una fila de la cola y la misma fila ya subida tienen que decir lo mismo: si no, el
   * autogol del rival saldría «Jugador» mientras espera y «En propia · #4» al subir.
   * La regla es la de core (`isRivalOwnGoal`, `rivalActorLabel`), la misma de `detail.ts`.
   */
  it('el control usa las reglas de core para el autogol del rival y el rival sin dorsal', () => {
    const src = leer(CONTROL);
    expect(src).toMatch(/isRivalOwnGoal\(\{[\s\S]*?rivalDorsal: r\.rival_dorsal/);
    expect(src).toContain('rivalActorLabel(r.rival_dorsal)');
    expect(src).toContain('ownGoal: autogol || autogolRival');
  });
});
