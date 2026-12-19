/**
 * Fuente `api_ffcv`: la API de la FFCV, con el lector de F-3 debajo.
 *
 * Es la fuente para cuando el club tenga sus códigos (decisión de Jose, 19-12-2026). Hoy
 * la API contesta 403 al lector, así que con esta fuente los botones fallarán con
 * «respuesta HTTP 403» hasta entonces; eso es un fallo con nombre, no un silencio.
 *
 * ── POR QUÉ `pendientes` AHORRA AQUÍ Y NO EN LA WEB ─────────────────────────────────
 * La API da los partidos jornada a jornada: la temporada entera de un equipo son ~29
 * llamadas (las jornadas, más la lista de jornadas), ~443 para los 15. Con `pendientes`
 * se pide la lista de jornadas, la siguiente y las aplazadas que diga quien llama: 2 por
 * equipo en una semana normal.
 *
 * Las aplazadas las tiene que decir quien llama porque la API no publica qué jornadas
 * pasadas tienen un partido nuestro sin jugar sin leerlas todas, que es justo lo que se
 * quiere evitar.
 */

import {
  leerCalendarioDeEquipo,
  leerJornadas,
  leerPartidosDeJornada,
  mapearPartido,
} from '../calendario';
import type { FfcvConfig } from '../client';
import { partirFecha } from '../fecha';
import { zonedFields } from '../../events/tz';
import { TIMEZONE_OLA1 } from '../../events/types';
import type { JornadaCruda } from '../types';
import {
  esDescanso,
  filtrarPendientes,
  type AlcanceLectura,
  type EquipoDeFuente,
  type FuenteFfcv,
  type LecturaDeEquipo,
  type PartidoLeido,
} from './fuente';
import type { SeccionFfcv } from './secciones';

/**
 * Lo que cubre hoy: lo que F-3 ya sabe leer. Resultados y clasificación los publica la
 * API, pero se declaran cuando tengan su lector; las sanciones no se piden.
 */
export const SECCIONES_API_FFCV: ReadonlySet<SeccionFfcv> = new Set<SeccionFfcv>([
  'partidos',
  'horarios',
  'campos',
]);

/** `aaaammdd` como número, para comparar días sin pasar por husos. */
function diaComoNumero(anio: number, mes: number, dia: number): number {
  return anio * 10_000 + mes * 100 + dia;
}

/**
 * La jornada siguiente por el CALENDARIO de la FFCV: la primera cuya fecha es hoy o
 * después, en hora de Madrid. Null si ya no queda ninguna.
 */
export function jornadaSiguienteDelGrupo(
  jornadas: readonly JornadaCruda[],
  ahoraIso: string,
): number | null {
  const z = zonedFields(new Date(ahoraIso), TIMEZONE_OLA1);
  const hoy = diaComoNumero(z.year, z.month + 1, z.day);
  let siguiente: number | null = null;
  for (const j of jornadas) {
    const n = Number((j.codjornada ?? '').trim());
    const f = partirFecha(j.fecha_jornada ?? '');
    if (!Number.isInteger(n) || !f) continue;
    if (diaComoNumero(f.anio, f.mes, f.dia) < hoy) continue;
    if (siguiente === null || n < siguiente) siguiente = n;
  }
  return siguiente;
}

async function leerPendientesDeEquipo(
  eq: EquipoDeFuente,
  ahoraIso: string,
  aplazadas: readonly number[],
  cfg: FfcvConfig,
): Promise<LecturaDeEquipo> {
  const jornadas = await leerJornadas(eq.grupo, cfg);
  if (!jornadas.ok) return jornadas;

  const aLeer = new Set<number>(aplazadas);
  const siguiente = jornadaSiguienteDelGrupo(jornadas.datos, ahoraIso);
  if (siguiente !== null) aLeer.add(siguiente);

  const partidos: PartidoLeido[] = [];
  for (const n of [...aLeer].sort((a, b) => a - b)) {
    const r = await leerPartidosDeJornada(
      { temporada: eq.temporada, competicion: eq.competicion, grupo: eq.grupo, jornada: String(n) },
      cfg,
    );
    if (!r.ok) return r;
    for (const crudo of r.datos) {
      const nuestro =
        crudo.cod_equipo_local === eq.codigoEquipo ||
        crudo.cod_equipo_visitante === eq.codigoEquipo;
      if (!nuestro) continue;
      const p = mapearPartido(crudo, n, eq.codigoEquipo);
      if (!p) {
        return {
          ok: false,
          fallo: {
            motivo: 'api',
            detalle: `partido ilegible en la jornada ${n} (acta ${String(crudo.codacta)})`,
          },
        };
      }
      const leido = { ...p, suspendido: false };
      if (!esDescanso(leido)) partidos.push(leido);
    }
  }
  return { ok: true, datos: filtrarPendientes(partidos, ahoraIso) };
}

export function crearFuenteApiFfcv(cfg: FfcvConfig = {}): FuenteFfcv {
  return {
    id: 'api_ffcv',
    cubre: SECCIONES_API_FFCV,
    leerPartidos: async (equipos, alcance: AlcanceLectura) => {
      const out = new Map<string, LecturaDeEquipo>();
      // En serie: el marcapasos es compartido y la cuota de la FFCV también.
      for (const eq of equipos) {
        if (alcance.tipo === 'temporada') {
          const r = await leerCalendarioDeEquipo(
            {
              temporada: eq.temporada,
              competicion: eq.competicion,
              grupo: eq.grupo,
              codigoEquipo: eq.codigoEquipo,
            },
            cfg,
          );
          out.set(
            eq.codigoEquipo,
            r.ok
              ? {
                  ok: true,
                  datos: r.datos.partidos
                    .map((p) => ({ ...p, suspendido: false }))
                    .filter((p) => !esDescanso(p)),
                }
              : r,
          );
          continue;
        }
        out.set(
          eq.codigoEquipo,
          await leerPendientesDeEquipo(
            eq,
            alcance.ahoraIso,
            alcance.aplazadas?.get(eq.codigoEquipo) ?? [],
            cfg,
          ),
        );
      }
      return out;
    },
  };
}
