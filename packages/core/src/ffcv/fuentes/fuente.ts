/**
 * Las FUENTES de los datos federados, y lo que cada una cubre.
 *
 * ── POR QUÉ HAY DOS ─────────────────────────────────────────────────────────────────
 * Decisión de Jose (19-12-2026): el portal se construye con dos fuentes posibles. Mientras
 * el club no tenga sus códigos de la FFCV se lee la web del club (udfonteta.es), y cuando
 * los tenga se lee la FFCV directamente. «El cambio de fuente debe ser un ajuste, no
 * reescribir nada.» Por eso quien importa habla con un `FuenteFfcv` y nunca con una de
 * las dos implementaciones.
 *
 * ── CADA FUENTE DECLARA QUÉ CUBRE ───────────────────────────────────────────────────
 * Decisión de Jose (19-12-2026): la pantalla pinta todas las secciones y desactiva las
 * que la fuente activa no cubre. Se declara EN la fuente porque la que sabe lo que trae
 * es ella; una lista aparte en la pantalla se desincronizaría.
 *
 * Una fuente solo declara una sección cuando tiene un lector que la lee de verdad. Lo
 * que el origen publica pero aquí no se sabe leer todavía NO se declara: un botón activo
 * que no puede traer nada es peor que uno apagado.
 */

import type { FfcvResultado } from '../client';
import type { PartidoFfcv } from '../types';
import type { SeccionFfcv } from './secciones';

export const FUENTES_FFCV = ['web_club', 'api_ffcv'] as const;
export type FuenteFfcvId = (typeof FUENTES_FFCV)[number];

/** Lo que una fuente necesita saber de un equipo. Son las cuatro columnas de F-1. */
export type EquipoDeFuente = {
  codigoEquipo: string;
  temporada: string;
  competicion: string;
  grupo: string;
};

/** Un partido nuestro tal como lo entrega cualquier fuente. */
export type PartidoLeido = PartidoFfcv & {
  /** El origen lo da por suspendido o aplazado. La API no lo publica: allí es siempre false. */
  suspendido: boolean;
};

/**
 * QUÉ PARTIDOS SE TRAEN.
 *
 *  · `temporada`: todos. Es la carga completa de inicio de temporada, que se queda como
 *    botón manual (decisión de Jose, 19-12-2026).
 *  · `pendientes`: la jornada siguiente y, de las pasadas, los partidos nuestros que
 *    siguen sin jugar. Decisión de Jose (19-12-2026): «un aplazado conserva su jornada y
 *    si no, no se entera nadie».
 *
 * `aplazadas` solo lo usa la API, que no puede saber qué jornadas pasadas tienen un
 * partido nuestro sin jugar sin leerlas todas; se las tiene que decir quien llama. La web
 * del club trae la temporada entera de una vez y lo calcula ella sola.
 */
export type AlcanceLectura =
  | { tipo: 'temporada' }
  | {
      tipo: 'pendientes';
      ahoraIso: string;
      aplazadas?: ReadonlyMap<string, readonly number[]>;
    };

/** La lectura de UN equipo. Aislar por equipo es la decisión 2 de F-4. */
export type LecturaDeEquipo = FfcvResultado<PartidoLeido[]>;

export type FuenteFfcv = {
  id: FuenteFfcvId;
  cubre: ReadonlySet<SeccionFfcv>;
  /** Una entrada por cada equipo pedido, con la clave `codigoEquipo`. */
  leerPartidos: (
    equipos: readonly EquipoDeFuente[],
    alcance: AlcanceLectura,
  ) => Promise<Map<string, LecturaDeEquipo>>;
};

/**
 * ¿Es la jornada en que el equipo DESCANSA? No es un partido y no se importa.
 *
 * Medido el 19-12-2026 en la web del club: el descanso viene como una fila más, con su
 * acta (26562916, Benjamín A, jornada 3), rival «Descansa», código de rival `-1`, sin
 * hora y sin campo. Es la misma acta que en octubre se quedó fuera por no traer hora;
 * con la hora de relleno entraría como el partido «Descansa - Benjamín A». Se mira el
 * código (que es lo que dice que no hay rival) y también el nombre, porque la API no se
 * ha podido medir y no se sabe qué código pone ella.
 */
export function esDescanso(p: Pick<PartidoLeido, 'rival' | 'codigoRival'>): boolean {
  return p.codigoRival.trim() === '-1' || /^descansa$/i.test(p.rival.trim());
}

export function cubreSeccion(fuente: Pick<FuenteFfcv, 'cubre'>, seccion: SeccionFfcv): boolean {
  return fuente.cubre.has(seccion);
}

/**
 * La jornada siguiente: la más baja que tiene un partido de aquí en adelante. Null si no
 * queda ninguno, que pasa a final de temporada.
 */
export function jornadaSiguiente(
  partidos: readonly Pick<PartidoLeido, 'jornada' | 'fechaHoraIso'>[],
  ahoraIso: string,
): number | null {
  const ahora = Date.parse(ahoraIso);
  let siguiente: number | null = null;
  for (const p of partidos) {
    if (Date.parse(p.fechaHoraIso) < ahora) continue;
    if (siguiente === null || p.jornada < siguiente) siguiente = p.jornada;
  }
  return siguiente;
}

/**
 * El filtro de `pendientes`, igual para las dos fuentes: la jornada siguiente entera, y
 * de lo anterior solo lo que no se ha jugado.
 *
 * Un partido de la jornada siguiente que ya se jugó (un viernes, mirado el sábado) entra
 * igual, porque es de esa jornada. Lo que NO entra es lo ya jugado de jornadas pasadas:
 * eso no va a moverse.
 */
export function filtrarPendientes<
  P extends Pick<PartidoLeido, 'jornada' | 'fechaHoraIso' | 'jugado'>,
>(partidos: readonly P[], ahoraIso: string): P[] {
  const ahora = Date.parse(ahoraIso);
  const siguiente = jornadaSiguiente(partidos, ahoraIso);
  return partidos.filter(
    (p) => p.jornada === siguiente || (Date.parse(p.fechaHoraIso) < ahora && !p.jugado),
  );
}
