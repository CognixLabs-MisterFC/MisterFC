import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../supabase/types';
import type { Role } from '../../auth/current-user';
import {
  STAFF_LOGIN_EMAIL_ROLES,
  canSeeStaffLoginEmails,
  getStaffLoginEmailsFromClient,
} from '../login-email';

/**
 * 10-12-2026 — email de entrada del cuerpo técnico, solo para la dirección del club.
 * La autoridad es la función SQL (pgTAP `club_staff_login_emails.sql`); aquí se fija
 * QUIÉN pregunta y que un fallo no se confunda con «nadie tiene email».
 */
function cliente(resp: { data: unknown; error: unknown }) {
  const llamadas: { nombre: string; args: Record<string, unknown> }[] = [];
  const db = {
    rpc: (nombre: string, args: Record<string, unknown>) => {
      llamadas.push({ nombre, args });
      return Promise.resolve(resp);
    },
  } as unknown as SupabaseClient<Database>;
  return { db, llamadas };
}

describe('email de entrada del cuerpo técnico', () => {
  it('lo ve exactamente la dirección: admin_club y director', () => {
    expect([...STAFF_LOGIN_EMAIL_ROLES].sort()).toEqual(['admin_club', 'director']);
    for (const r of [
      'coordinador',
      'entrenador_principal',
      'entrenador_ayudante',
      'jugador',
    ] as Role[]) {
      expect(canSeeStaffLoginEmails(r)).toBe(false);
    }
  });

  it('dirección: pregunta a club_staff_login_emails por SU club y mapea membership → email', async () => {
    const { db, llamadas } = cliente({
      data: [
        { membership_id: 'm1', email: 'uno@club.es' },
        { membership_id: 'm2', email: 'dos@club.es' },
      ],
      error: null,
    });
    const r = await getStaffLoginEmailsFromClient(db, 'club-1', 'director');
    expect(llamadas).toEqual([
      { nombre: 'club_staff_login_emails', args: { p_club_id: 'club-1' } },
    ]);
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(Object.fromEntries(r.byMembership)).toEqual({ m1: 'uno@club.es', m2: 'dos@club.es' });
  });

  it('quien no es dirección: ni siquiera pregunta (hidden)', async () => {
    const { db, llamadas } = cliente({ data: [], error: null });
    const r = await getStaffLoginEmailsFromClient(db, 'club-1', 'coordinador');
    expect(r).toEqual({ kind: 'hidden' });
    expect(llamadas).toHaveLength(0);
  });

  it('un fallo de la lectura es ERROR, no un mapa vacío, y se reporta', async () => {
    const errores: unknown[] = [];
    const { db } = cliente({ data: null, error: { message: 'forbidden' } });
    const r = await getStaffLoginEmailsFromClient(db, 'club-1', 'admin_club', (e) =>
      errores.push(e),
    );
    expect(r).toEqual({ kind: 'error' });
    expect(errores).toHaveLength(1);
  });

  it('una respuesta que no es una lista también es ERROR', async () => {
    const { db } = cliente({ data: { membership_id: 'm1' }, error: null });
    const r = await getStaffLoginEmailsFromClient(db, 'club-1', 'admin_club');
    expect(r).toEqual({ kind: 'error' });
  });
});
