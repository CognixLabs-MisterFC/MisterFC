import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/types';
import type { Role } from '../auth/current-user';

type DbClient = SupabaseClient<Database>;

/**
 * EMAIL DE ENTRADA del cuerpo técnico (el de `auth.users`, con el que la persona
 * entra en la app). Decisión de Jose, 10-12-2026: lo ve la DIRECCIÓN de ese club,
 * en el listado de Cuerpo técnico y en la ficha.
 *
 * No es `memberships.contact_email`: ese es un contacto que el club teclea a mano.
 *
 * La autoridad es la función SQL `club_staff_login_emails` (mig 20261130000000),
 * que lanza `forbidden` a quien no sea admin_club/director de ese club. Esta lista
 * solo decide si la pantalla PREGUNTA: si alguien la ensancha, la base le dirá que
 * no y la pantalla lo mostrará como error, no como «sin email».
 */
export const STAFF_LOGIN_EMAIL_ROLES: readonly Role[] = ['admin_club', 'director'];

export function canSeeStaffLoginEmails(role: Role): boolean {
  return STAFF_LOGIN_EMAIL_ROLES.includes(role);
}

/**
 * Tres estados, y no dos: `hidden` (este rol no los ve, no hay columna), `ok` (con
 * el mapa membership → email) y `error` (la lectura falló). Un fallo NO se
 * devuelve como mapa vacío: en pantalla se leería «nadie tiene email».
 */
export type StaffLoginEmails =
  | { kind: 'hidden' }
  | { kind: 'ok'; byMembership: ReadonlyMap<string, string> }
  | { kind: 'error' };

export async function getStaffLoginEmailsFromClient(
  supabase: DbClient,
  clubId: string,
  role: Role,
  onError?: (err: unknown) => void,
): Promise<StaffLoginEmails> {
  if (!canSeeStaffLoginEmails(role)) return { kind: 'hidden' };
  const { data, error } = await supabase.rpc('club_staff_login_emails', {
    p_club_id: clubId,
  });
  if (error || !Array.isArray(data)) {
    onError?.(error ?? new Error('club_staff_login_emails: respuesta sin filas'));
    return { kind: 'error' };
  }
  const byMembership = new Map<string, string>();
  for (const row of data) {
    if (row && typeof row.membership_id === 'string' && typeof row.email === 'string') {
      byMembership.set(row.membership_id, row.email);
    }
  }
  return { kind: 'ok', byMembership };
}
