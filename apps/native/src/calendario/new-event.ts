import {
  APP_EVENT_TYPES,
  TIMEZONE_OLA1,
  fromZonedFields,
  parseSingleTeamEventInput,
  type AppEventType,
  type SingleTeamEventInput,
} from '@misterfc/core';

/**
 * Punto 1 (ronda de pruebas) — lógica PURA del formulario «Nuevo evento» de la app:
 * un evento SUELTO de UN equipo. Decisiones de Jose (18 y 19-12-2026): «Empieza por
 * un evento suelto de un equipo, sin repetición»; «Sin Torneo, correcto»; campos
 * tipo, título, fecha, inicio, fin opcional, lugar opcional y rival (solo partido y
 * amistoso).
 *
 * Las horas son HORA DEL CLUB (Europe/Madrid), como en la web: el selector nativo
 * devuelve un `Date` del dispositivo; se toman sus campos locales (día, hora,
 * minuto) y se interpretan en la zona del club con `fromZonedFields`.
 */

export const NEW_EVENT_TYPES: readonly AppEventType[] = APP_EVENT_TYPES;

/** Tipos que llevan rival (mismo criterio que `opponent_only_match_friendly`). */
export function typeHasOpponent(type: AppEventType): boolean {
  return type === 'match' || type === 'friendly';
}

export type DayParts = { year: number; month: number; day: number };
export type TimeParts = { hour: number; minute: number };

export type NewEventForm = {
  type: AppEventType;
  teamId: string | null;
  title: string;
  date: DayParts | null;
  start: TimeParts | null;
  end: TimeParts | null;
  location: string;
  opponent: string;
};

export type NewEventError =
  | 'team_required'
  | 'title_required'
  | 'date_required'
  | 'start_required'
  | 'end_before_start'
  | 'invalid';

/** Campos locales del `Date` que devuelve el selector (zona del dispositivo). */
export function dayPartsOf(d: Date): DayParts {
  return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
}
export function timePartsOf(d: Date): TimeParts {
  return { hour: d.getHours(), minute: d.getMinutes() };
}

function clubInstant(day: DayParts, time: TimeParts): string {
  return fromZonedFields(
    day.year,
    day.month,
    day.day,
    time.hour,
    time.minute,
    TIMEZONE_OLA1,
  ).toISOString();
}

/**
 * Construye el cuerpo de `/api/events/create`. Valida lo que la pantalla puede
 * explicar (equipo, título, fecha, inicio, fin ≥ inicio) y, al final, pasa el
 * cuerpo por el MISMO parser que el servidor: lo que sale `ok` el servidor lo
 * acepta en forma (la RLS decide el permiso aparte).
 */
export function buildNewEventBody(
  form: NewEventForm,
): { ok: true; body: SingleTeamEventInput } | { ok: false; error: NewEventError } {
  if (!form.teamId) return { ok: false, error: 'team_required' };
  const title = form.title.trim();
  if (!title) return { ok: false, error: 'title_required' };
  if (!form.date) return { ok: false, error: 'date_required' };
  if (!form.start) return { ok: false, error: 'start_required' };

  const starts_at = clubInstant(form.date, form.start);
  const ends_at = form.end ? clubInstant(form.date, form.end) : null;
  if (ends_at && Date.parse(ends_at) < Date.parse(starts_at)) {
    return { ok: false, error: 'end_before_start' };
  }

  const location = form.location.trim();
  const opponent = form.opponent.trim();
  const parsed = parseSingleTeamEventInput({
    type: form.type,
    target: { kind: 'team', team_id: form.teamId },
    title,
    starts_at,
    ends_at,
    all_day: false,
    location_name: location || null,
    location_address: null,
    // El rival escrito y luego cambiado a Entreno/Otro NO viaja: el servidor lo
    // rechazaría (`opponent_only_match_friendly`) por un campo que ya no se ve.
    opponent_name: typeHasOpponent(form.type) && opponent ? opponent : null,
    notes: null,
    recurrence_rule: null,
  });
  if (!parsed.ok) return { ok: false, error: 'invalid' };
  return { ok: true, body: parsed.data };
}
