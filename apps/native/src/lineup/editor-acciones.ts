/**
 * Editor de alineación de la app: lo PURO de los puntos 3 y 4 de la ronda de pruebas
 * (18-12-2026).
 *
 * 4 · Zona «Descartados», como el panel de la web: llevar ahí a un jugador lo DESCARTA
 * (decisión de convocatoria, que core propaga a todas las alineaciones del partido);
 * sacar a un descartado al banquillo o al campo lo REINCLUYE en el banquillo, como la
 * web. En un partido de torneo la alineación no escribe la convocatoria
 * (`writesCallup`): no hay zona ni se descarta.
 *
 * 3 · Tocar al jugador y luego dónde va, además de arrastrar. El primer toque
 * selecciona; el segundo (un hueco, otro titular, el banquillo, «Descartados») lo
 * lleva. Tocar al mismo lo deselecciona; tocar a otro del banquillo o de descartados
 * cambia la selección; tocar a otro titular es ponerlo en su sitio (cambio).
 */
export type BoardTarget =
  | { kind: 'field'; slotCode: string }
  | { kind: 'bench' }
  | { kind: 'discarded' };

export type BoardAction =
  | {
      kind: 'move';
      playerId: string;
      target: { kind: 'field'; slotCode: string } | { kind: 'bench' };
    }
  | { kind: 'discard'; playerId: string }
  | { kind: 'reinclude'; playerId: string };

/** Qué hace llevar a `playerId` a `target` (arrastrando o tocando). null = nada. */
export function actionFor(
  playerId: string,
  target: BoardTarget,
  ctx: { isDiscarded: (playerId: string) => boolean; writesCallup: boolean },
): BoardAction | null {
  const discarded = ctx.isDiscarded(playerId);
  if (target.kind === 'discarded') {
    return !discarded && ctx.writesCallup ? { kind: 'discard', playerId } : null;
  }
  if (discarded) return ctx.writesCallup ? { kind: 'reinclude', playerId } : null;
  return { kind: 'move', playerId, target };
}

export type TapTarget = { kind: 'player'; playerId: string; slotCode: string | null } | BoardTarget;

/** Un toque: la nueva selección y, si toca, el movimiento que dispara. */
export function resolveTap(
  selected: string | null,
  tap: TapTarget,
  ctx: { isDiscarded: (playerId: string) => boolean; writesCallup: boolean },
): { selected: string | null; action: BoardAction | null } {
  if (tap.kind === 'player') {
    if (selected === tap.playerId) return { selected: null, action: null };
    if (selected != null && tap.slotCode != null) {
      return {
        selected: null,
        action: actionFor(selected, { kind: 'field', slotCode: tap.slotCode }, ctx),
      };
    }
    return { selected: tap.playerId, action: null };
  }
  if (selected == null) return { selected: null, action: null };
  return { selected: null, action: actionFor(selected, tap, ctx) };
}
