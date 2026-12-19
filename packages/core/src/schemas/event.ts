/**
 * F3 — Schemas Zod para eventos (spec 3.0 §6).
 */

import { z } from 'zod';
import { EVENT_TYPES } from '../events/types';

export const EVENT_TARGET_KINDS = ['team', 'category', 'club'] as const;

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const recurrenceRuleSchema = z
  .object({
    freq: z.literal('weekly'),
    interval: z.number().int().min(1).max(4),
    by_weekday: z
      .array(z.number().int().min(0).max(6))
      .min(1)
      .max(7),
    // count = número de SEMANAS de la serie, no de hijos.
    count: z.number().int().min(1).max(52).optional(),
    until: z.string().regex(isoDateRegex).optional(),
  })
  .refine(
    (d) => (d.count != null) !== (d.until != null),
    { message: 'count_xor_until' }
  );
export type RecurrenceRuleInput = z.infer<typeof recurrenceRuleSchema>;

const targetSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('team'),
    team_id: z.string().uuid({ message: 'team_id_invalid' }),
  }),
  z.object({
    kind: z.literal('category'),
    category_id: z.string().uuid({ message: 'category_id_invalid' }),
  }),
  z.object({ kind: z.literal('club') }),
]);

export const eventInputSchema = z
  .object({
    type: z.enum(EVENT_TYPES, { message: 'type_invalid' }),
    target: targetSchema,
    title: z
      .string()
      .trim()
      .min(1, { message: 'title_required' })
      .max(200, { message: 'title_too_long' }),
    starts_at: z.string().datetime({ message: 'starts_at_invalid' }),
    ends_at: z
      .string()
      .datetime({ message: 'ends_at_invalid' })
      .nullable(),
    all_day: z.boolean(),
    location_name: z.string().trim().max(160).nullable(),
    location_address: z.string().trim().max(240).nullable(),
    opponent_name: z.string().trim().max(120).nullable(),
    notes: z.string().nullable(),
    recurrence_rule: recurrenceRuleSchema.nullable(),
  })
  .superRefine((d, ctx) => {
    if (d.ends_at != null) {
      const s = Date.parse(d.starts_at);
      const e = Date.parse(d.ends_at);
      if (e < s) {
        ctx.addIssue({
          code: 'custom',
          path: ['ends_at'],
          message: 'ends_at_before_starts_at',
        });
      }
    }
    if (
      d.opponent_name != null &&
      d.opponent_name.length > 0 &&
      !(d.type === 'match' || d.type === 'friendly')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['opponent_name'],
        message: 'opponent_only_match_friendly',
      });
    }
  });
export type EventInput = z.infer<typeof eventInputSchema>;

/**
 * F13B — alta de un TORNEO. Crea en una sola acción la CABECERA
 * (evento `type='tournament'`, aloja la convocatoria única) + su 1er PARTIDO
 * (evento `type='match'`, `round=1`, `tournament_id`=cabecera). `title` es el
 * nombre del torneo; `starts_at`/`opponent_name`/`location_*` son los del 1er
 * cruce. El torneo es siempre de un EQUIPO (la convocatoria y el partido exigen
 * `team_id`), por eso se pide `team_id` directo y no el target genérico.
 */
export const tournamentInputSchema = z
  .object({
    team_id: z.string().uuid({ message: 'team_id_invalid' }),
    title: z
      .string()
      .trim()
      .min(1, { message: 'title_required' })
      .max(200, { message: 'title_too_long' }),
    starts_at: z.string().datetime({ message: 'starts_at_invalid' }),
    ends_at: z.string().datetime({ message: 'ends_at_invalid' }).nullable(),
    all_day: z.boolean(),
    location_name: z.string().trim().max(160).nullable(),
    location_address: z.string().trim().max(240).nullable(),
    opponent_name: z.string().trim().max(120).nullable(),
    notes: z.string().nullable(),
  })
  .superRefine((d, ctx) => {
    if (d.ends_at != null && Date.parse(d.ends_at) < Date.parse(d.starts_at)) {
      ctx.addIssue({
        code: 'custom',
        path: ['ends_at'],
        message: 'ends_at_before_starts_at',
      });
    }
  });
export type TournamentInput = z.infer<typeof tournamentInputSchema>;

/**
 * F13B (T-4) — alta del SIGUIENTE partido de un torneo existente. La ronda y el
 * `tournament_id` los pone la acción (no el cliente). La fecha es obligatoria; el
 * rival y el lugar son opcionales porque el cruce siguiente suele conocerse
 * después (editable luego con la edición de evento). La convocatoria se hereda de
 * la cabecera (T-2), así que aquí no hay nada de plantilla.
 */
export const tournamentMatchInputSchema = z.object({
  starts_at: z.string().datetime({ message: 'starts_at_invalid' }),
  opponent_name: z.string().trim().max(120).nullable().optional(),
  location_name: z.string().trim().max(160).nullable().optional(),
  location_address: z.string().trim().max(240).nullable().optional(),
});
export type TournamentMatchInput = z.infer<typeof tournamentMatchInputSchema>;

export const updateEventModes = ['single', 'this_and_future', 'series'] as const;
export type UpdateEventMode = (typeof updateEventModes)[number];

export const deleteEventModes = ['single', 'this_and_future', 'series'] as const;
export type DeleteEventMode = (typeof deleteEventModes)[number];

/**
 * Punto 1 (ronda de pruebas, 18/19-12-2026) — tipos que la APP deja crear. Sin
 * `tournament`: el torneo tiene su propia alta (cabecera + 1er partido) en la web
 * y no es «un evento suelto». Decisión de Jose, 19-12: «Sin Torneo, correcto».
 */
export const APP_EVENT_TYPES = [
  'training',
  'match',
  'friendly',
  'other',
] as const satisfies readonly (typeof EVENT_TYPES)[number][];
export type AppEventType = (typeof APP_EVENT_TYPES)[number];

export type SingleTeamEventInput = EventInput & {
  type: AppEventType;
  target: { kind: 'team'; team_id: string };
  recurrence_rule: null;
};

export type SingleTeamEventParse =
  | { ok: true; data: SingleTeamEventInput }
  | {
      ok: false;
      error: 'invalid_input' | 'not_team' | 'recurrence_not_allowed' | 'type_not_allowed';
      detail?: string;
    };

/**
 * Punto 1 — lo que acepta `/api/events/create` (la app): un evento SUELTO de UN
 * equipo. Mismo `eventInputSchema` que la web (mismos mensajes) y, encima, tres
 * recortes: destino equipo, sin repetición y sin torneo. Decisión de Jose, 18-12:
 * «Empieza por un evento suelto de un equipo, sin repetición.»
 */
export function parseSingleTeamEventInput(raw: unknown): SingleTeamEventParse {
  const parsed = eventInputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'invalid_input',
      detail: parsed.error.issues[0]?.message,
    };
  }
  const d = parsed.data;
  if (d.target.kind !== 'team') return { ok: false, error: 'not_team' };
  if (d.recurrence_rule !== null) {
    return { ok: false, error: 'recurrence_not_allowed' };
  }
  if (!(APP_EVENT_TYPES as readonly string[]).includes(d.type)) {
    return { ok: false, error: 'type_not_allowed' };
  }
  return { ok: true, data: d as SingleTeamEventInput };
}
