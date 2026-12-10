import { describe, expect, it } from 'vitest';
import { countTrainingMarks } from '../staff-queries';

/**
 * «Marcados / plantilla» del listado de asistencia. Desde la migración
 * 20261132000000 la familia solo lee la asistencia de sus hijos (decisión de Jose,
 * 10-12-2026): sus dos lados se recortan a sus hijos, o el listado diría «1/3» y
 * pondría como pendiente un entreno con la lista pasada.
 */
const events = [{ id: 'ev-1', team_id: 't-1', starts_at: '2026-11-10T18:00:00Z' }];
const roster = [
  { team_id: 't-1', player_id: 'hijo', joined_at: '2026-09-01', left_at: null },
  { team_id: 't-1', player_id: 'compi', joined_at: '2026-09-01', left_at: null },
  { team_id: 't-1', player_id: 'otro', joined_at: '2026-09-01', left_at: null },
  // Llegó después del entreno: no cuenta en su plantilla.
  { team_id: 't-1', player_id: 'tarde', joined_at: '2026-11-20', left_at: null },
  // Otro equipo: no cuenta.
  { team_id: 't-2', player_id: 'ajeno', joined_at: '2026-09-01', left_at: null },
];

describe('countTrainingMarks', () => {
  it('staff (sin recorte): marcas y plantilla del equipo entero a la fecha', () => {
    const marks = [
      { event_id: 'ev-1', player_id: 'hijo' },
      { event_id: 'ev-1', player_id: 'compi' },
      { event_id: 'ev-1', player_id: 'otro' },
    ];
    const out = countTrainingMarks({ events, marks, roster, onlyPlayerIds: null });
    expect(out.get('ev-1')).toEqual({ marked: 3, roster: 3 });
  });

  it('familia con la lista pasada: 1/1, no 1/3 (lo que lee tras la migración)', () => {
    // Tras la migración la familia solo recibe la marca de su hijo.
    const marks = [{ event_id: 'ev-1', player_id: 'hijo' }];
    const out = countTrainingMarks({ events, marks, roster, onlyPlayerIds: ['hijo'] });
    expect(out.get('ev-1')).toEqual({ marked: 1, roster: 1 });
  });

  it('familia: aunque le lleguen marcas ajenas, solo cuentan las de sus hijos', () => {
    const marks = [
      { event_id: 'ev-1', player_id: 'compi' },
      { event_id: 'ev-1', player_id: 'otro' },
    ];
    const out = countTrainingMarks({ events, marks, roster, onlyPlayerIds: ['hijo'] });
    expect(out.get('ev-1')).toEqual({ marked: 0, roster: 1 });
  });

  it('familia con el hijo aún sin entrar en el equipo a esa fecha: 0/0', () => {
    const out = countTrainingMarks({ events, marks: [], roster, onlyPlayerIds: ['tarde'] });
    expect(out.get('ev-1')).toEqual({ marked: 0, roster: 0 });
  });
});
