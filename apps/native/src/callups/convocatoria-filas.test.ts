import { describe, expect, it, vi } from 'vitest';
import { WRITE_INVALIDATIONS } from '@/data/cache-resources';
import { lineupRoleByPlayer, weekTrainingFor } from './convocatoria-filas';

// El mapa de invalidaciones carga el bus de caché, que carga el almacén nativo.
vi.mock('@/data/secure-cache-backing', () => ({
  secureCacheBacking: {
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
  },
}));

describe('convocatoria del staff: titular o suplente (punto 5)', () => {
  it('el campo es titular y el banquillo, suplente', () => {
    expect(
      lineupRoleByPlayer([
        { playerId: 'a', location: 'field' },
        { playerId: 'b', location: 'bench' },
      ]),
    ).toEqual({ a: 'starter', b: 'substitute' });
  });

  it('quien no está en la alineación no lleva etiqueta', () => {
    const roles = lineupRoleByPlayer([{ playerId: 'a', location: 'field' }]);
    expect(roles.c).toBeUndefined();
  });

  it('sin alineación, nadie lleva etiqueta', () => {
    expect(lineupRoleByPlayer([])).toEqual({});
  });
});

describe('convocatoria del staff: entrenos de la semana (punto 2)', () => {
  const weekly = { totalTrainings: 4, byPlayer: { a: { attended: 3, total: 4 } } };

  it('«3 de 4»: los suyos de los de la semana', () => {
    expect(weekTrainingFor(weekly, 'a')).toEqual({ attended: 3, total: 4 });
  });

  it('sin fila propia cuenta 0 de los de la semana (no desaparece)', () => {
    expect(weekTrainingFor(weekly, 'z')).toEqual({ attended: 0, total: 4 });
  });

  it('sin entrenos esa semana, no se enseña nada', () => {
    expect(weekTrainingFor({ totalTrainings: 0, byPlayer: {} }, 'a')).toBeNull();
    expect(weekTrainingFor(null, 'a')).toBeNull();
  });
});

describe('convocatoria ↔ alineación: cada una refresca a la otra', () => {
  it('convocar o descartar refresca la alineación (el descartado sale del banquillo)', () => {
    expect(WRITE_INVALIDATIONS.upsertCallupDecision).toContain('alineacion');
  });

  it('cambiar la alineación refresca la convocatoria del staff (titular/suplente)', () => {
    expect(WRITE_INVALIDATIONS.setLineup).toContain('convocatoria-staff');
  });
});
