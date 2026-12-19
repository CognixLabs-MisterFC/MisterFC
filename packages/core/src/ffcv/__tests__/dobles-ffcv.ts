/**
 * Los dobles de F-4, compartidos por `importar.test.ts` y `portal.test.ts`. Los datos son
 * los REALES del Infantil B (jornadas 1 y 2, ficha, campo propio y catálogo).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../supabase/types';
import { COLUMNAS_DE_LA_FFCV, type EquipoParaImportar, type EventoExistente } from '../importar';
import type { FfcvFetch, PartidoCrudo } from '../types';

export const EQUIPO: EquipoParaImportar = {
  teamId: '0091eb5b-d8f0-43c3-9c63-3b371a81cd9c',
  clubId: '194df434-34e1-4b21-b659-e203f3231142',
  nombre: 'Infantil B',
  ffcvTeamCode: '15140',
  ffcvSeasonCode: '22',
  ffcvCompetitionCode: '905431987',
  ffcvGroupCode: '905432005',
};
export const ACTOR = 'aaaaaaaa-0000-4000-8000-000000000001';

/** La jornada 1 REAL del Infantil B. */
export const J1: PartidoCrudo = {
  campo: 'Polideportivo Mpal. de Nazaret F-11',
  cod_equipo_local: '906821360',
  cod_equipo_visitante: '15140',
  codacta: '26539172',
  estado: '0',
  fecha: '18/10/2026',
  hora: '10:30',
  local: "C.D. At. Nazaret 'C'",
  visitante: "U.D. Fonteta 'B'",
};
/** La jornada 2 REAL: en casa, a las 16:00 del sábado. */
export const J2: PartidoCrudo = {
  campo: 'Polideportivo Mpal. Quatre Carreres F-11',
  cod_equipo_local: '15140',
  cod_equipo_visitante: '900100100',
  codacta: '26539179',
  estado: '0',
  fecha: '24/10/2026',
  hora: '16:00',
  local: "U.D. Fonteta 'B'",
  visitante: "C.D. Jesuitas Valencia-S. Fútbol 'E'",
};

/** Doble de la API: dos jornadas, con los partidos que se le pasen. */
export function apiConJornadas(porJornada: Record<string, PartidoCrudo[]>): FfcvFetch {
  return async (url) => {
    if (url.includes('jornadas_fetch')) {
      return new Response(
        JSON.stringify({
          estado: '1',
          jornadas: Object.keys(porJornada).map((j) => ({ codjornada: j })),
        }),
        { status: 200 },
      );
    }
    const m = /cod_jornada=(\d+)/.exec(url);
    const j = m?.[1] ?? '1';
    return new Response(
      JSON.stringify({ estado: '1', jornada: j, partidos: porJornada[j] ?? [] }),
      { status: 200 },
    );
  };
}
export const CFG = { token: 'a'.repeat(64), esperar: async () => {}, intentos: 2 };

export type Insercion = Record<string, unknown>;

/**
 * La jornada 1 TAL COMO ESTÁ EN LA BASE tras el alta del 2026-10-12. Sirve para el caso
 * normal del repaso: la FFCV no ha movido nada y no debe escribirse ni una fila.
 *
 * Ojo al `starts_at`: la base lo devuelve con `+00:00` y nosotros construimos `.000Z`.
 * Son el MISMO instante escritos distinto, y por eso el fixture usa la forma de la base:
 * si la comparación fuera textual, este test sería el que lo cazara.
 */
export const FILA_J1_EN_LA_BASE: Partial<EventoExistente & { ffcv_match_code: string }> = {
  id: 'e0000000-0000-4000-8000-000000000001',
  ffcv_match_code: '26539172',
  starts_at: '2026-10-18T08:30:00+00:00',
  title: 'C.D. At. Nazaret C - Infantil B',
  location_name: 'Polideportivo Mpal. de Nazaret F-11',
  location_address: null,
  opponent_name: 'C.D. At. Nazaret C',
  ffcv_round: 1,
};

/**
 * Cliente falso.
 *
 * ── EL GRITO QUE CAMBIA, Y POR QUÉ ──────────────────────────────────────────────────
 * Hasta el 2026-10-13 este doble tenía `update` LANZANDO una excepción, porque la
 * decisión era «solo crea» y queríamos que cualquier ruta de actualización colada se
 * delatara. Esa alarma hizo su trabajo: salta en cuanto se añadió el repaso.
 *
 * Ahora actualizar es lo que se pide, así que el doble lo DEJA pasar — pero sigue
 * gritando si el parche toca una columna que NO es de la FFCV. Eso es justo lo que no
 * debe pasar nunca: el repaso no puede llevarse por delante las notas del entrenador, la
 * aprobación ni la cancelación.
 */
export function cliente(opciones: {
  /** Actas que ya existen, con los valores que tienen en la base. */
  eventos?: Partial<EventoExistente & { ffcv_match_code: string }>[];
  errorLectura?: { message: string };
  errorInsert?: { message: string; code?: string };
  errorUpdate?: { message: string };
  equipos?: Record<string, unknown>[];
}): { db: SupabaseClient<Database>; inserciones: Insercion[]; parches: Insercion[] } {
  const inserciones: Insercion[] = [];
  const parches: Insercion[] = [];
  const lecturaEventos = {
    select: () => lecturaEventos,
    eq: () => lecturaEventos,
    order: () => lecturaEventos,
    not: () =>
      Promise.resolve(
        opciones.errorLectura
          ? { data: null, error: opciones.errorLectura }
          : { data: opciones.eventos ?? [], error: null },
      ),
  };
  const lecturaEquipos = {
    select: () => lecturaEquipos,
    eq: () => lecturaEquipos,
    order: () => Promise.resolve({ data: opciones.equipos ?? [], error: null }),
  };
  const db = {
    from: (tabla: string) => ({
      ...(tabla === 'teams' ? lecturaEquipos : lecturaEventos),
      insert: (fila: Insercion) => {
        inserciones.push(fila);
        return Promise.resolve({ error: opciones.errorInsert ?? null });
      },
      update: (parche: Insercion) => {
        for (const clave of Object.keys(parche)) {
          if (!(COLUMNAS_DE_LA_FFCV as readonly string[]).includes(clave)) {
            throw new Error(
              `el repaso ha tocado \`${clave}\`, que NO es de la FFCV: las notas, la aprobacion y la cancelacion son de MisterFC`,
            );
          }
        }
        parches.push(parche);
        return {
          eq: () => Promise.resolve({ error: opciones.errorUpdate ?? null }),
        };
      },
    }),
  } as unknown as SupabaseClient<Database>;
  return { db, inserciones, parches };
}

/** La ficha REAL del Infantil B: de aquí sale el campo propio, que el catálogo no tiene. */
export const FICHA = {
  estado: '1',
  codigo_equipo: '15140',
  nombre_equipo: "U.D. Fonteta 'B'",
  codigo_categoria: '7818',
  codigo_campo: '5338',
  campo: 'Polideportivo Mpal. Quatre Carreres F-11',
};
/** Lo que devuelve `datos_campo.php?codcampo=5338`, literal. */
export const CAMPO_PROPIO = {
  nombre_campo: 'Polideportivo Mpal. Quatre Carreres F-11',
  direccion: 'Carrer d`Angel de Villena, s/n',
  localidad: 'Valencia',
  provincia: 'Valencia',
  codigo_postal: '46013',
};
/** Una página de catálogo con el campo de Nazaret y SIN el nuestro, como la de verdad. */
export const CATALOGO = {
  estado: '1',
  total_paginas: '1',
  total_registros: '1',
  campos: [
    {
      codigo: '5174',
      nombre: 'Polideportivo Mpal. de Nazaret F-11',
      direccion: 'Carrer Fernando Morais de la Horra',
      localidad: 'Valencia',
      provincia: 'Valencia',
      codigo_postal: '46024',
    },
  ],
};

export function apiCompleta(opciones: {
  porJornada?: Record<string, PartidoCrudo[]>;
  catalogo?: unknown;
  ficha?: unknown;
  campo?: unknown;
  statusCatalogo?: number;
}): FfcvFetch {
  const jornadas = apiConJornadas(opciones.porJornada ?? { '1': [J1], '2': [J2] });
  return async (url, init) => {
    if (url.includes('campos.php')) {
      return new Response(JSON.stringify(opciones.catalogo ?? CATALOGO), {
        status: opciones.statusCatalogo ?? 200,
      });
    }
    if (url.includes('ver_equipo')) {
      return new Response(JSON.stringify(opciones.ficha ?? FICHA), { status: 200 });
    }
    if (url.includes('datos_campo')) {
      return new Response(JSON.stringify(opciones.campo ?? CAMPO_PROPIO), { status: 200 });
    }
    return jornadas(url, init);
  };
}

export const FILA_EQUIPO = {
  id: EQUIPO.teamId,
  name: EQUIPO.nombre,
  club_id: EQUIPO.clubId,
  ffcv_team_code: EQUIPO.ffcvTeamCode,
  ffcv_season_code: EQUIPO.ffcvSeasonCode,
  ffcv_competition_code: EQUIPO.ffcvCompetitionCode,
  ffcv_group_code: EQUIPO.ffcvGroupCode,
};
