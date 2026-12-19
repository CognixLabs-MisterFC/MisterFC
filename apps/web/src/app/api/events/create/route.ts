/**
 * Punto 1 (ronda de pruebas) — Endpoint «crear evento» de la app: UN evento SUELTO de
 * UN equipo, sin repetición y sin torneo (`parseSingleTeamEventInput`). Mismo
 * invariante que el resto de route handlers nativos: bearer → 401; el INSERT va con
 * el cliente del USUARIO (RLS `events_insert_managers` = el gate → 403). El club se
 * deriva del equipo (sin cookie no hay club activo). La regla del festivo (F14F-4) es
 * la de la web: `createSingleTeamEventWeb` usa las mismas piezas que `createEvent`.
 *
 * Respuestas: 200 {ok, eventId, approvalStatus} · 401 · 400 invalid/recorte ·
 * 403 forbidden · 404 equipo no visible · 500.
 */

import { NextResponse } from 'next/server';
import { resolveUserFromRequest } from '@/lib/resolve-user';
import { createSingleTeamEventWeb } from '@/lib/events-create';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const auth = await resolveUserFromRequest(req);
  if (!auth) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }

  const res = await createSingleTeamEventWeb(auth.supabase, auth.user.id, raw);
  if (!res.success) {
    const status =
      res.error === 'forbidden'
        ? 403
        : res.error === 'team_not_found'
          ? 404
          : res.error === 'db'
            ? 500
            : 400;
    return NextResponse.json({ error: res.error, detail: res.detail }, { status });
  }
  return NextResponse.json({
    ok: true,
    eventId: res.event_id,
    approvalStatus: res.approval_status ?? null,
  });
}
