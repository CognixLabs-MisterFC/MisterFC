/**
 * Competición — el aviso de SANCIÓN NUEVA (`ffcv_sanction_new`), lo que no es SQL.
 *
 * Las filas las crea la base (`ffcv_avisar_sanciones_nuevas`, migs 20261141 y
 * 20261142) para el cuerpo técnico del equipo: los cinco puestos de `team_staff`. El
 * payload trae los INGREDIENTES, no la frase: `team_id`, `team_name`, `person_kind`,
 * `person_name`, `sanctioned_on`, `round`, `matches_banned`, `reason`. La frase se
 * compone al pintar (la campana, en el idioma de quien mira) y al enviar (el push, en
 * el idioma de quien lo recibe: `profiles.locale`, que lee el drenador).
 *
 * Aquí está lo que comparten la web, la app y el drenador: a dónde lleva el aviso y
 * el texto del push.
 */

/** La pestaña de la pantalla del equipo a la que lleva el aviso. */
export const FFCV_SANCTION_TAB = 'sanciones';

/** Traductor del namespace `competicion.aviso` (admite números para el plural). */
export type FfcvSanctionTranslate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

function asRecord(payload: unknown): Record<string, unknown> | null {
  return payload != null && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : null;
}

function str(p: Record<string, unknown> | null, key: string): string | undefined {
  const v = p?.[key];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

/** El id del equipo del aviso, o undefined si el payload no lo trae. */
export function ffcvSanctionTeamId(payload: unknown): string | undefined {
  return str(asRecord(payload), 'team_id');
}

/**
 * Destino WEB del aviso, SIN locale: la pantalla del equipo en la pestaña Sanciones.
 * null si el payload no trae el equipo (no se inventa un destino).
 */
export function ffcvSanctionWebPath(payload: unknown): string | null {
  const teamId = ffcvSanctionTeamId(payload);
  return teamId ? `/competicion/${teamId}?tab=${FFCV_SANCTION_TAB}` : null;
}

/**
 * Título y cuerpo del push. `t` tiene que estar en el idioma de quien lo RECIBE.
 *
 *   título: «Nueva sanción · Infantil A» (sin equipo: «Nueva sanción»)
 *   cuerpo: «Pepe Pérez: 2 partidos» (sin partidos: solo el nombre)
 *
 * Partidos de castigo solo si es un número entero positivo: un 0 o un dato raro no
 * se pinta como «0 partidos».
 */
export function ffcvSanctionPushText(
  t: FfcvSanctionTranslate,
  payload: unknown,
): { title: string; body: string } {
  const p = asRecord(payload);
  const team = str(p, 'team_name');
  const person = str(p, 'person_name');
  const m = p?.matches_banned;
  const matches = typeof m === 'number' && Number.isInteger(m) && m > 0 ? m : null;

  const title = team ? t('push_title', { team }) : t('push_title_generic');
  let body = '';
  if (person && matches !== null) body = t('push_body_matches', { person, matches });
  else if (person) body = person;
  return { title, body };
}
