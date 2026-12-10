import { describe, it, expect } from 'vitest';
import {
  ADMIN_ROLES,
  MANAGER_ROLES,
  STAFF_ROLES,
  COACH_ROLES,
  ALL_CLUB_ROLES,
  IMPORT_PLAYERS_ROLES,
  SEASON_ROLLOVER_ROLES,
} from '../roles';

/**
 * F1B-3 — red anti-deriva: fija qué rol pertenece a qué familia. En particular
 * que 'director' entra en admin/manager/staff (paridad con admin en UI) y NO en
 * coach (coach = identidad de equipo, no rol de club).
 */
describe('familias de rol de club', () => {
  it('director está en admin/manager/staff (= admin en datos/vistas)', () => {
    expect(ADMIN_ROLES).toContain('director');
    expect(MANAGER_ROLES).toContain('director');
    expect(STAFF_ROLES).toContain('director');
  });

  it('director NO está en COACH_ROLES (no es entrenador de equipo)', () => {
    expect(COACH_ROLES).not.toContain('director');
  });

  it('COACH_ROLES = solo entrenadores de equipo', () => {
    expect([...COACH_ROLES].sort()).toEqual([
      'entrenador_ayudante',
      'entrenador_principal',
    ]);
  });

  it('ADMIN_ROLES = admin + director + coordinador', () => {
    expect([...ADMIN_ROLES].sort()).toEqual([
      'admin_club',
      'coordinador',
      'director',
    ]);
  });

  it('MANAGER_ROLES = ADMIN_ROLES + entrenador_principal', () => {
    expect([...MANAGER_ROLES].sort()).toEqual([
      'admin_club',
      'coordinador',
      'director',
      'entrenador_principal',
    ]);
  });

  it('STAFF_ROLES = todo el cuerpo técnico de club (incl. ayudante), sin jugador', () => {
    expect([...STAFF_ROLES].sort()).toEqual([
      'admin_club',
      'coordinador',
      'director',
      'entrenador_ayudante',
      'entrenador_principal',
    ]);
    expect(STAFF_ROLES).not.toContain('jugador');
  });

  // La lista de Cuerpo técnico se construye con STAFF_ROLES: es el club entero
  // menos los jugadores. Si algún día aparece un rol de club nuevo y nadie lo
  // añade a STAFF_ROLES, esa gente sería INVISIBLE en la pantalla — ni lista ni
  // ficha, sin error ninguno. Este test ata las dos listas para que el olvido
  // salga en rojo aquí y no en producción.
  it('STAFF_ROLES + jugador = ALL_CLUB_ROLES (ningún rol se queda fuera)', () => {
    expect([...STAFF_ROLES, 'jugador'].sort()).toEqual([...ALL_CLUB_ROLES].sort());
  });

  // 10-12-2026 — importar CSV de jugadores: el director entra (se había quedado
  // fuera de la acción por un olvido), el coordinador no (C-2b).
  it('IMPORT_PLAYERS_ROLES = cuerpo técnico sin coordinador (con director)', () => {
    expect([...IMPORT_PLAYERS_ROLES].sort()).toEqual([
      'admin_club',
      'director',
      'entrenador_ayudante',
      'entrenador_principal',
    ]);
  });

  // 10-12-2026 — cambio de temporada: el director entra (las funciones del
  // rollover eran anteriores al rol), el coordinador no.
  it('SEASON_ROLLOVER_ROLES = admin_club y director', () => {
    expect([...SEASON_ROLLOVER_ROLES].sort()).toEqual(['admin_club', 'director']);
  });

  it('las familias de gestión son subconjuntos coherentes', () => {
    // admin ⊆ manager ⊆ staff
    for (const r of ADMIN_ROLES) expect(MANAGER_ROLES).toContain(r);
    for (const r of MANAGER_ROLES) expect(STAFF_ROLES).toContain(r);
  });

  it('ALL_CLUB_ROLES tiene los 6 roles', () => {
    expect([...ALL_CLUB_ROLES].sort()).toEqual([
      'admin_club',
      'coordinador',
      'director',
      'entrenador_ayudante',
      'entrenador_principal',
      'jugador',
    ]);
  });
});
