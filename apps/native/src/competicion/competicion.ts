import {
  getActiveSeasonLabelFromClient,
  leerIndiceDeCompeticionFromClient,
  leerVistaDeEquipoFromClient,
  type FilaDelIndice,
  type VistaDelEquipo,
} from '@misterfc/core';
import type { NativeDbClient } from '@/data/client-data';

/**
 * Competición en la app — la lógica de las pantallas, fuera del componente para poder
 * probarla en Node. Lo que se pinta lo calcula core (#868); aquí está lo que es SOLO de
 * la app: cómo se lee con la caché offline, qué línea lleva cada equipo del índice, la
 * fecha y qué `teamId` de la URL se acepta.
 */

/**
 * El índice del club en su temporada activa. Un fallo de lectura LANZA: `useCached`
 * sirve entonces lo último bueno con el banner de sin conexión, y si no hay nada
 * guardado la pantalla dice que no se ha podido cargar. Devolver `[]` aquí sería
 * guardarlo en la caché como «el club no tiene equipos».
 */
export async function leerIndice(sb: NativeDbClient, clubId: string): Promise<FilaDelIndice[]> {
  const season = await getActiveSeasonLabelFromClient(sb, clubId);
  const r = await leerIndiceDeCompeticionFromClient(sb, { clubId, season });
  if (r.ok) return r.datos;
  throw new Error(r.motivo === 'lectura' ? r.detalle : r.motivo);
}

export type VistaLeida = { encontrado: true; vista: VistaDelEquipo } | { encontrado: false };

/**
 * La pantalla de un equipo. «No encontrado» (no existe, no es del club o la RLS no lo
 * deja ver) es una respuesta, no un fallo: se devuelve y se guarda. Un fallo de lectura
 * lanza, por lo mismo que el índice.
 */
export async function leerVista(
  sb: NativeDbClient,
  clubId: string,
  teamId: string,
): Promise<VistaLeida> {
  const r = await leerVistaDeEquipoFromClient(sb, { clubId, teamId });
  if (r.ok) return { encontrado: true, vista: r.datos };
  if (r.motivo === 'no_encontrado') return { encontrado: false };
  throw new Error(r.detalle);
}

/** La segunda línea de cada equipo del índice: la clave del catálogo y sus valores. */
export function lineaDelIndice(f: FilaDelIndice): {
  clave: string;
  valores?: Record<string, number>;
} {
  if (f.estado === 'sin_vincular') return { clave: 'competicion.index.not_linked' };
  if (f.estado === 'sin_datos') return { clave: 'competicion.index.no_data' };
  if (f.posicion === null) return { clave: 'competicion.index.not_in_standings' };
  return {
    clave: 'competicion.index.position_points',
    valores: { posicion: f.posicion, puntos: f.puntos ?? 0 },
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * El `teamId` llega por la URL y acaba en la clave de caché, que solo admite
 * `[A-Za-z0-9_.-]` y LANZA si no (dentro del render: pantalla rota). Uno que no sea un
 * uuid se trata como ausente, y la pantalla dice «no encontrado».
 */
export function teamIdValido(teamId: string | null | undefined): string | null {
  return teamId && UUID_RE.test(teamId) ? teamId : null;
}

/**
 * Una fecha `YYYY-MM-DD` de la FFCV (sin hora) como «4 octubre», con el mes del
 * catálogo (la app no usa `Intl` para nombres: `va` no es un locale de Intl). Se parte
 * a mano para que ningún huso la mueva de día: `new Date('2026-10-04')` es medianoche
 * UTC, que en un huso negativo ya es el día 3.
 */
export function fechaDeGrupo(t: (key: string) => string, ymd: string): string {
  const [, mes, dia] = ymd.split('-');
  const m = Number(mes);
  const d = Number(dia);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1) return ymd;
  return `${d} ${t(`calendario.date.month.${m - 1}`)}`;
}
