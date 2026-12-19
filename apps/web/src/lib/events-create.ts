import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  TIMEZONE_OLA1,
  parseSingleTeamEventInput,
  zonedFields,
  type Database,
  type SingleTeamEventParse,
} from '@misterfc/core';

/**
 * Punto 1 (ronda de pruebas) — piezas del ALTA de un evento que comparten la Server
 * Action web (`calendario/actions.ts`, cookie) y el route handler nativo
 * (`/api/events/create`, bearer). Extraídas del inline de `createEvent` SIN cambiar
 * su comportamiento, para que la regla del festivo (F14F-4) viva en un solo sitio.
 */

type Supa = SupabaseClient<Database>;

const TZ = TIMEZONE_OLA1;

/**
 * F14F-3 — clave de día local del club (Europe/Madrid) 'YYYY-MM-DD', con el MISMO
 * criterio que mark_holiday en BD. zonedFields.month es 0-based.
 */
export function madridDateKey(d: Date): string {
  const z = zonedFields(d, TZ);
  return `${z.year}-${String(z.month + 1).padStart(2, '0')}-${String(z.day).padStart(2, '0')}`;
}

export type SingleTrainingApproval = {
  approvalCols: {
    approval_status?: string;
    approved_by?: string;
    approved_at?: string;
  };
  pendingApproval: boolean;
};

/**
 * F14F-4 — un training SUELTO (sin recurrencia) creado en un día FESTIVO queda
 * PENDIENTE de aprobación de dirección. Si lo crea quien puede aprobar
 * (admin/director), se crea APROBADO directo. Las series NO entran aquí (las
 * salta F-3); los partidos y demás tipos tampoco. Solo el suelto de training.
 */
export async function resolveSingleTrainingApproval(
  supabase: Supa,
  clubId: string,
  userId: string,
  data: { type: string; starts_at: string; recurrence_rule: unknown },
): Promise<SingleTrainingApproval> {
  if (data.recurrence_rule || data.type !== 'training') {
    return { approvalCols: {}, pendingApproval: false };
  }
  const key = madridDateKey(new Date(data.starts_at));
  const { data: hol } = await supabase
    .from('holidays')
    .select('id')
    .eq('club_id', clubId)
    .eq('date', key)
    .maybeSingle();
  if (!hol) return { approvalCols: {}, pendingApproval: false };
  const { data: isApprover } = await supabase.rpc('user_is_admin_or_director', {
    p_club_id: clubId,
  });
  if (isApprover) {
    return {
      approvalCols: {
        approval_status: 'approved',
        approved_by: userId,
        approved_at: new Date().toISOString(),
      },
      pendingApproval: false,
    };
  }
  return { approvalCols: { approval_status: 'pending' }, pendingApproval: true };
}

/**
 * F14F-4 — avisa a la DIRECCIÓN (admin/director del club) de que hay un training
 * pendiente de aprobar. Deep-link al calendario, donde lo ven marcado y pueden
 * decidir (también en la cola de la home de dirección).
 */
export async function notifyApprovalRequested(
  supabase: Supa,
  clubId: string,
  ev: { event_id: string; team_id: string | null; title: string; starts_at: string },
): Promise<void> {
  const { data: mans } = await supabase
    .from('memberships')
    .select('profile_id')
    .eq('club_id', clubId)
    .in('role', ['admin_club', 'director']);
  const recipients = Array.from(
    new Set((mans ?? []).map((r) => r.profile_id).filter(Boolean)),
  ) as string[];
  if (recipients.length === 0) return;

  const whenEs = new Date(ev.starts_at).toLocaleString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TZ,
  });
  const { emitNotificationFanOut } = await import('@/lib/notify-bus');
  await emitNotificationFanOut(
    recipients.map((u) => ({ user_id: u })),
    {
      type: 'training_approval_requested',
      in_app_payload: {
        event_id: ev.event_id,
        team_id: ev.team_id,
        title: ev.title,
        starts_at: ev.starts_at,
        deep_link: '/calendario',
      },
      push_payload: {
        title: `Entrenamiento en festivo por aprobar: ${ev.title}`,
        body: whenEs,
        deep_link: '/es/calendario',
        tag: `training_approval_requested:${ev.event_id}`,
      },
      dedupe_base_prefix: `training_approval_requested:${ev.event_id}:${ev.starts_at}`,
    },
  );
}

export type SingleTeamEventResult =
  | { success: true; event_id: string; approval_status?: string }
  | {
      success: false;
      error:
        | Extract<SingleTeamEventParse, { ok: false }>['error']
        | 'team_not_found'
        | 'forbidden'
        | 'cross_club'
        | 'db';
      detail?: string;
    };

/**
 * Punto 1 — alta de UN evento SUELTO de UN equipo desde la app (bearer). Sin cookie
 * no hay «club activo»: el club se DERIVA del equipo, leído con el cliente del
 * USUARIO (si la RLS no le deja ver el equipo → `team_not_found`). Quién puede
 * crear lo decide la RLS `events_insert_managers` (`user_can_manage_event`): un
 * 42501 → `forbidden`. Festivo: la MISMA regla que la web
 * (`resolveSingleTrainingApproval` + `notifyApprovalRequested`).
 */
export async function createSingleTeamEventWeb(
  supabase: Supa,
  userId: string,
  raw: unknown,
): Promise<SingleTeamEventResult> {
  const parsed = parseSingleTeamEventInput(raw);
  if (!parsed.ok) {
    return { success: false, error: parsed.error, detail: parsed.detail };
  }
  const data = parsed.data;
  const teamId = data.target.team_id;

  const { data: team, error: teamErr } = await supabase
    .from('teams')
    .select('id, categories!inner(club_id)')
    .eq('id', teamId)
    .maybeSingle();
  if (teamErr) return { success: false, error: 'db', detail: teamErr.message };
  const clubId = (team as { categories: { club_id: string } } | null)?.categories.club_id;
  if (!team || !clubId) return { success: false, error: 'team_not_found' };

  const { approvalCols, pendingApproval } = await resolveSingleTrainingApproval(
    supabase,
    clubId,
    userId,
    data,
  );

  const { data: row, error } = await supabase
    .from('events')
    .insert({
      club_id: clubId,
      team_id: teamId,
      category_id: null,
      type: data.type,
      title: data.title,
      notes: data.notes,
      starts_at: data.starts_at,
      ends_at: data.ends_at,
      all_day: data.all_day,
      location_name: data.location_name,
      location_address: data.location_address,
      opponent_name: data.opponent_name,
      recurrence_rule: null,
      created_by: userId,
      ...approvalCols,
    })
    .select('id')
    .single();

  if (error || !row) {
    if (error?.code === '42501') return { success: false, error: 'forbidden' };
    if (error?.code === '23514') {
      return { success: false, error: 'cross_club', detail: error.message };
    }
    return { success: false, error: 'db', detail: error?.message };
  }

  if (pendingApproval) {
    await notifyApprovalRequested(supabase, clubId, {
      event_id: row.id as string,
      team_id: teamId,
      title: data.title,
      starts_at: data.starts_at,
    });
  }

  return {
    success: true,
    event_id: row.id as string,
    approval_status: approvalCols.approval_status,
  };
}
