import { describe, it, expect } from 'vitest';
import {
  STRATEGY_TYPES,
  PLAY_SIGNAL_IDS,
  PLAY_SIGNAL_CATALOG,
  isStrategyType,
  isPlaySignalId,
  getPlaySignal,
  filterByStrategyType,
} from '../signals';

describe('strategy types', () => {
  it('son los 4 esperados', () => {
    expect([...STRATEGY_TYPES]).toEqual(['corner', 'falta', 'saque_banda', 'saque_centro']);
  });
  it('isStrategyType valida', () => {
    expect(isStrategyType('corner')).toBe(true);
    expect(isStrategyType('penalti')).toBe(false);
    expect(isStrategyType(null)).toBe(false);
  });
});

describe('catálogo de señas', () => {
  it('tiene exactamente 10 señas y coincide con PLAY_SIGNAL_IDS en orden', () => {
    expect(PLAY_SIGNAL_CATALOG).toHaveLength(10);
    expect(PLAY_SIGNAL_IDS).toHaveLength(10);
    expect(PLAY_SIGNAL_CATALOG.map((s) => s.id)).toEqual([...PLAY_SIGNAL_IDS]);
  });

  it('ids únicos', () => {
    expect(new Set(PLAY_SIGNAL_CATALOG.map((s) => s.id)).size).toBe(10);
  });

  it('cada seña tiene labelKey y formas dibujables (base + gesto)', () => {
    for (const sgn of PLAY_SIGNAL_CATALOG) {
      expect(sgn.labelKey).toBeTruthy();
      // base = cabeza + tronco + 2 piernas (4) + al menos 1 forma de gesto.
      expect(sgn.shapes.length).toBeGreaterThanOrEqual(5);
      for (const sh of sgn.shapes) {
        expect(['line', 'circle', 'path']).toContain(sh.t);
      }
    }
  });

  it('isPlaySignalId y getPlaySignal', () => {
    expect(isPlaySignalId('puno_alto')).toBe(true);
    expect(isPlaySignalId('saludo')).toBe(false);
    expect(getPlaySignal('mano_cadera')?.id).toBe('mano_cadera');
    expect(getPlaySignal('nope')).toBeUndefined();
  });
});

describe('filterByStrategyType — filtro del Playbook del equipo (09-12-2026)', () => {
  const filas = [
    { id: 'c', strategy_type: 'corner' as const },
    { id: 'f', strategy_type: 'falta' as const },
    { id: 'b', strategy_type: 'saque_banda' as const },
    { id: 's', strategy_type: 'saque_centro' as const },
    { id: 'sin', strategy_type: null },
  ];

  it('«Todas» (null) devuelve todo, también las jugadas SIN tipo', () => {
    expect(filterByStrategyType(filas, null).map((f) => f.id)).toEqual(['c', 'f', 'b', 's', 'sin']);
  });

  it.each(STRATEGY_TYPES)('«%s» devuelve solo las de ese tipo, nunca las sin tipo', (tipo) => {
    const r = filterByStrategyType(filas, tipo);
    expect(r).toHaveLength(1);
    expect(r[0]!.strategy_type).toBe(tipo);
  });

  it('cada jugada con tipo sale en exactamente UN filtro (ninguna queda escondida)', () => {
    const vistas = STRATEGY_TYPES.flatMap((t) => filterByStrategyType(filas, t).map((f) => f.id));
    expect(vistas.sort()).toEqual(['b', 'c', 'f', 's']);
  });
});
