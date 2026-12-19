import { describe, expect, it } from 'vitest';
import { actionFor, resolveTap } from './editor-acciones';

const ctx = (discarded: string[] = [], writesCallup = true) => ({
  isDiscarded: (id: string) => discarded.includes(id),
  writesCallup,
});

describe('llevar a un jugador a un sitio (arrastrar o tocar)', () => {
  it('a un hueco o al banquillo es un movimiento normal', () => {
    expect(actionFor('a', { kind: 'field', slotCode: 'GK' }, ctx())).toEqual({
      kind: 'move',
      playerId: 'a',
      target: { kind: 'field', slotCode: 'GK' },
    });
    expect(actionFor('a', { kind: 'bench' }, ctx())).toEqual({
      kind: 'move',
      playerId: 'a',
      target: { kind: 'bench' },
    });
  });

  it('a «Descartados» lo descarta (punto 4)', () => {
    expect(actionFor('a', { kind: 'discarded' }, ctx())).toEqual({
      kind: 'discard',
      playerId: 'a',
    });
  });

  it('un descartado al banquillo o al campo se reincluye', () => {
    expect(actionFor('a', { kind: 'bench' }, ctx(['a']))).toEqual({
      kind: 'reinclude',
      playerId: 'a',
    });
    expect(actionFor('a', { kind: 'field', slotCode: 'GK' }, ctx(['a']))).toEqual({
      kind: 'reinclude',
      playerId: 'a',
    });
  });

  it('un descartado a «Descartados» no hace nada', () => {
    expect(actionFor('a', { kind: 'discarded' }, ctx(['a']))).toBeNull();
  });

  it('partido de torneo: ni se descarta ni se reincluye desde la alineación', () => {
    expect(actionFor('a', { kind: 'discarded' }, ctx([], false))).toBeNull();
    expect(actionFor('a', { kind: 'bench' }, ctx(['a'], false))).toBeNull();
  });
});

describe('tocar al jugador y luego dónde va (punto 3)', () => {
  it('el primer toque selecciona y no mueve nada', () => {
    expect(resolveTap(null, { kind: 'player', playerId: 'a', slotCode: null }, ctx())).toEqual({
      selected: 'a',
      action: null,
    });
  });

  it('con uno seleccionado, tocar un hueco lo coloca y limpia la selección', () => {
    expect(resolveTap('a', { kind: 'field', slotCode: 'ST' }, ctx())).toEqual({
      selected: null,
      action: { kind: 'move', playerId: 'a', target: { kind: 'field', slotCode: 'ST' } },
    });
  });

  it('tocar a otro TITULAR es ponerlo en su sitio (cambio)', () => {
    expect(resolveTap('a', { kind: 'player', playerId: 'b', slotCode: 'CB' }, ctx())).toEqual({
      selected: null,
      action: { kind: 'move', playerId: 'a', target: { kind: 'field', slotCode: 'CB' } },
    });
  });

  it('tocar a otro del banquillo cambia la selección', () => {
    expect(resolveTap('a', { kind: 'player', playerId: 'b', slotCode: null }, ctx())).toEqual({
      selected: 'b',
      action: null,
    });
  });

  it('tocar al mismo lo deselecciona', () => {
    expect(resolveTap('a', { kind: 'player', playerId: 'a', slotCode: 'GK' }, ctx())).toEqual({
      selected: null,
      action: null,
    });
  });

  it('tocar el banquillo o «Descartados» con uno seleccionado lo lleva allí', () => {
    expect(resolveTap('a', { kind: 'bench' }, ctx()).action).toEqual({
      kind: 'move',
      playerId: 'a',
      target: { kind: 'bench' },
    });
    expect(resolveTap('a', { kind: 'discarded' }, ctx()).action).toEqual({
      kind: 'discard',
      playerId: 'a',
    });
  });

  it('sin nadie seleccionado, tocar un sitio no hace nada', () => {
    expect(resolveTap(null, { kind: 'bench' }, ctx())).toEqual({ selected: null, action: null });
    expect(resolveTap(null, { kind: 'field', slotCode: 'GK' }, ctx())).toEqual({
      selected: null,
      action: null,
    });
  });
});
