/**
 * F13.9a — Mapper REUSABLE de notificaciones in_app → ítem de feed legible.
 *
 * El TEXTO se compone en `@misterfc/core` (`notificationFeedText`), compartido con
 * la app nativa; aquí se añade lo específico de web: ICONO (lucide) y HREF.
 *
 * El `in_app_payload` que escribe el bus (F5.7, ver notify-bus.ts) NO guarda un
 * título legible (eso solo va en el `push_payload`): trae IDs + `deep_link`, y a
 * veces algún campo extra.
 *
 * El `href` se DERIVA de los IDs del payload (sin locale) porque los `deep_link`
 * guardados son inconsistentes (unos con `/${locale}`, otros con `/es` fijo,
 * otros sin locale); el panel los pinta con el <Link> de next-intl, que añade el
 * locale activo. Si falta el ID, se cae al `deep_link` guardado, normalizado.
 *
 * Es pieza central: la consume el panel de Inicio (13.9a) y la página /novedades.
 */

import type { ComponentType } from 'react';
import {
  ArrowUpCircle,
  Bell,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clapperboard,
  CreditCard,
  FileText,
  Gavel,
  Goal,
  ImageOff,
  Megaphone,
  MessageSquare,
  UserMinus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  ffcvSanctionWebPath,
  notificationFeedText,
  imageConsentPlayerOf,
  withImageConsentPlayerName,
  NO_IMAGE_CONSENT_PLAYERS,
  type ImageConsentPlayer,
  type ImageConsentPlayers,
} from '@misterfc/core';

/** Fila in_app tal como la lee `loadNotificationFeed` (subset de notifications). */
export type InAppNotificationRow = {
  id: string;
  type: string;
  payload: unknown;
  status: string;
  created_at: string;
};

/** Ítem ya listo para pintar (texto traducido + icono + destino + no-leído). */
export type MappedNotification = {
  id: string;
  Icon: ComponentType<{ className?: string }>;
  /** Texto ya traducido. */
  text: string;
  /** Ruta SIN locale para el <Link> de next-intl, o null si no hay destino. */
  href: string | null;
  /** No leído = la fila in_app sigue en `pending`. */
  unread: boolean;
  createdAt: string;
  /**
   * Imagen-2 — SOLO en `image_consent_revoked`: el jugador cuya foto hay que
   * retirar, resuelto en lectura (nombre + URL firmada). La fila lo pinta para que
   * el club vea CUÁL es la foto, no solo que existe. null en todo lo demás.
   */
  player?: ImageConsentPlayer | null;
};

/** Función de traducción del namespace `home.feed` (next-intl). */
type Translate = (key: string, values?: Record<string, string>) => string;

function asRecord(payload: unknown): Record<string, unknown> | null {
  return payload != null && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : null;
}

/** Lee un string no vacío del payload, o undefined. */
function str(payload: Record<string, unknown> | null, key: string): string | undefined {
  const v = payload?.[key];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function iconFor(type: string): ComponentType<{ className?: string }> {
  switch (type) {
    case 'new_announcement':
      return Megaphone;
    case 'callup_published':
    case 'callup_updated':
    case 'match_callup_reminder':
      return ClipboardCheck;
    case 'new_message':
      return MessageSquare;
    case 'play_published':
    case 'play_updated':
      return Clapperboard;
    case 'play_approved':
    case 'training_approved':
      return CheckCircle2;
    case 'exercise_rejected':
    case 'play_rejected':
    case 'training_rejected':
      return XCircle;
    case 'attendance_pending_reminder':
    case 'training_reminder':
    case 'event_updated':
    case 'training_cancelled':
    case 'training_reinstated':
    case 'training_approval_requested':
      return CalendarClock;
    case 'player_promoted':
      return ArrowUpCircle;
    case 'goal':
      return Goal;
    case 'development_report_published':
      return FileText;
    case 'evaluation_campaign_launched':
      return ClipboardList;
    case 'account_deletion_requested':
    case 'account_deletion_completed':
      return UserMinus;
    case 'image_consent_revoked':
      return ImageOff;
    case 'tutor_unlinked':
      return Users;
    case 'subscription_expiring':
      return CreditCard;
    case 'ffcv_sanction_new':
      return Gavel;
    default:
      return Bell;
  }
}

/** Quita el segmento de locale inicial (es|en|va) de un deep_link guardado. */
function normalizeDeepLink(payload: Record<string, unknown> | null): string | null {
  const dl = str(payload, 'deep_link');
  if (!dl || !dl.startsWith('/')) return null;
  const stripped = dl.replace(/^\/(es|en|va)(?=\/|$)/, '');
  return stripped === '' ? '/' : stripped;
}

/** Destino derivado de los IDs del payload (sin locale); fallback al deep_link. */
function hrefFor(type: string, payload: Record<string, unknown> | null): string | null {
  let derived: string | null = null;
  switch (type) {
    case 'new_announcement': {
      const id = str(payload, 'announcement_id');
      derived = id ? `/anuncios/${id}` : null;
      break;
    }
    case 'exercise_rejected': {
      const id = str(payload, 'exercise_id');
      derived = id ? `/ejercicios/${id}` : null;
      break;
    }
    case 'play_published': {
      const id = str(payload, 'play_id');
      // jugadores/familia → visor read-only del playbook (13.6), no el editor.
      derived = id ? `/mi-equipo/jugadas/${id}` : null;
      break;
    }
    case 'play_approved':
    case 'play_rejected':
    case 'play_updated': {
      // Destinatario staff → editor de la jugada del banco (JR-1; read-only si no
      // es aprobador). En play_updated apunta a la original ya actualizada.
      const id = str(payload, 'play_id');
      derived = id ? `/jugadas/${id}/editar` : null;
      break;
    }
    case 'new_message': {
      const id = str(payload, 'conversation_id');
      derived = id ? `/mensajes/${id}` : null;
      break;
    }
    case 'callup_published':
    case 'callup_updated':
    case 'match_callup_reminder': {
      const id = str(payload, 'event_id');
      derived = id ? `/convocatorias/${id}` : null;
      break;
    }
    case 'attendance_pending_reminder': {
      const id = str(payload, 'event_id');
      derived = id ? `/asistencia/${id}` : null;
      break;
    }
    case 'event_updated':
    case 'training_cancelled':
    case 'training_reinstated':
    case 'training_approval_requested':
    case 'training_approved':
    case 'training_rejected':
    case 'player_promoted': {
      // No hay vista de evento por jugador → al calendario (accesible a todos).
      derived = '/calendario';
      break;
    }
    case 'goal': {
      const id = str(payload, 'event_id');
      derived = id ? `/directos/${id}` : null;
      break;
    }
    case 'account_deletion_requested': {
      // BC-7. Al superadmin le lleva a la ficha del club en la consola (es donde
      // designa admin nuevo); al club, a la lista de miembros: ahí es donde la
      // persona figura de baja, y es la pantalla que ya exige admin_club/director,
      // el mismo público que recibe el aviso.
      const club = str(payload, 'club_id');
      derived = payload?.is_platform === true && club ? `/platform/${club}` : '/miembros';
      break;
    }
    case 'account_deletion_completed': {
      // Solo le llega a plataforma, y el club ya no tiene admin: a su ficha.
      const club = str(payload, 'club_id');
      derived = club ? `/platform/${club}` : null;
      break;
    }
    case 'tutor_unlinked': {
      // A la ficha del menor del que ahora es único tutor. `mi-ficha` selecciona
      // jugador por query param (un tutor puede tener varios hijos).
      const id = str(payload, 'player_id');
      derived = id ? `/mi-ficha?player=${id}` : '/mi-ficha';
      break;
    }
    case 'image_consent_revoked': {
      // Imagen-2 — a la ficha del jugador: dentro de MisterFC su foto está ahí y en
      // ningún otro sitio, y ahí es donde se quita. La ficha no la cierra un rol sino
      // la RLS de `players`, que es justo el mismo alcance de los destinatarios del
      // aviso (dirección del club y staff de sus equipos).
      const id = str(payload, 'player_id');
      derived = id ? `/jugadores/${id}` : null;
      break;
    }
    case 'ffcv_sanction_new':
      // Competición — a la pantalla del equipo, en la pestaña Sanciones.
      derived = ffcvSanctionWebPath(payload);
      break;
    case 'subscription_expiring':
      // SU-6b — a propósito SIN destino. `/suscripcion` rebota a quien todavía tiene
      // acceso (es el muro, y el muro solo es alcanzable estando bloqueado), y la
      // suscripción se gestiona en la tienda del móvil, no en la web: no hay pantalla
      // honesta a la que llevar. Fila informativa mientras no exista una de estado.
      derived = null;
      break;
    default:
      derived = null;
  }
  return derived ?? normalizeDeepLink(payload);
}

/**
 * Convierte una fila in_app en un ítem de feed listo para pintar.
 *
 * `players` (Imagen-2) trae los jugadores de los avisos de retirada de imagen ya
 * resueltos en lote por el loader. Es opcional y por defecto está vacío: quien no
 * pinta ese tipo de aviso no cambia en nada, y un aviso sin jugador resuelto (RLS,
 * jugador borrado) se degrada solo al texto genérico.
 */
export function mapNotification(
  row: InAppNotificationRow,
  t: Translate,
  players: ImageConsentPlayers = NO_IMAGE_CONSENT_PLAYERS,
): MappedNotification {
  const payload = asRecord(row.payload);
  return {
    id: row.id,
    Icon: iconFor(row.type),
    text: notificationFeedText(
      t,
      row.type,
      withImageConsentPlayerName(row.type, row.payload, players),
    ),
    href: hrefFor(row.type, payload),
    unread: row.status === 'pending',
    createdAt: row.created_at,
    player: imageConsentPlayerOf(row.type, row.payload, players),
  };
}
