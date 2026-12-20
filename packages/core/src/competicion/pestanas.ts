/**
 * Competición · lo que necesitan las cuatro pestañas de la pantalla de un equipo
 * (decisión de Jose, 20-12-2026): Clasificación, Calendario, Resultados y Sanciones.
 * Lógica pura: la comparten la web y la app.
 */
import type { JornadaVista, PartidoDeGrupo, SancionDeGrupo, Signo } from './vista';
import { resultadoDelEquipo } from './vista';

/** Las cuatro pestañas, en su orden. La primera es la que se abre por defecto. */
export const PESTANAS_DE_COMPETICION = [
  'clasificacion',
  'calendario',
  'resultados',
  'sanciones',
] as const;

export type PestanaDeCompeticion = (typeof PESTANAS_DE_COMPETICION)[number];

/** La pestaña que pide la URL, o Clasificación si no pide ninguna válida. */
export function pestanaDeCompeticion(valor: string | null | undefined): PestanaDeCompeticion {
  return PESTANAS_DE_COMPETICION.find((p) => p === valor) ?? 'clasificacion';
}

/** Un partido del equipo, visto desde él. */
export type PartidoDelCalendario = {
  acta: string;
  jornada: number;
  fecha: string | null;
  hora: string | null;
  enCasa: boolean;
  rival: string;
  estado: PartidoDeGrupo['status'];
  /** Solo si el partido está jugado y tiene los goles; si no, null. */
  resultado: { golesAFavor: number; golesEnContra: number; signo: Signo } | null;
};

/**
 * Los partidos del grupo que juega el equipo `codigo` (por código, nunca por nombre),
 * ordenados por jornada y, dentro de la jornada, por fecha y hora (sin fecha, al final).
 */
export function calendarioDelEquipo(
  partidos: readonly PartidoDeGrupo[],
  codigo: string,
): PartidoDelCalendario[] {
  return partidos
    .filter((p) => p.home_team_code === codigo || p.away_team_code === codigo)
    .sort((a, b) => a.round - b.round || momento(a).localeCompare(momento(b)))
    .map((p) => {
      const enCasa = p.home_team_code === codigo;
      const r = resultadoDelEquipo(p, codigo);
      return {
        acta: p.acta_code,
        jornada: p.round,
        fecha: p.match_date,
        hora: p.kickoff_time,
        enCasa,
        rival: enCasa ? p.away_team_name : p.home_team_name,
        estado: p.status,
        resultado: r
          ? { golesAFavor: r.golesAFavor, golesEnContra: r.golesEnContra, signo: r.signo }
          : null,
      };
    });
}

function momento(p: PartidoDeGrupo): string {
  return `${p.match_date ?? '9999-12-31'}T${p.kickoff_time ?? '99:99'}`;
}

/**
 * La jornada con la que abre Resultados: la más alta que tiene algún partido jugado. Si
 * no se ha jugado ninguna, la primera. Null si no hay jornadas.
 */
export function jornadaInicial(jornadas: readonly JornadaVista[]): number | null {
  let jugada: number | null = null;
  let primera: number | null = null;
  for (const j of jornadas) {
    if (primera === null || j.jornada < primera) primera = j.jornada;
    if (j.partidos.some((p) => p.status === 'jugado') && (jugada === null || j.jornada > jugada)) {
      jugada = j.jornada;
    }
  }
  return jugada ?? primera;
}

/** Una persona sancionada, como opción del filtro: su nombre y su tipo al lado. */
export type PersonaSancionada = {
  /** Identifica a la persona en el filtro: tipo y nombre juntos. */
  clave: string;
  nombre: string;
  tipo: SancionDeGrupo['person_kind'];
};

export type OpcionesDeSanciones = {
  /**
   * Las jornadas que traen las sanciones, de menor a mayor. Vacío si ninguna trae
   * jornada: entonces el filtro por jornada NO se enseña (decisión de Jose, 20-12).
   */
  jornadas: number[];
  /** Jugadores, entrenadores y delegados sancionados, por nombre. */
  personas: PersonaSancionada[];
};

function claveDePersona(s: Pick<SancionDeGrupo, 'person_kind' | 'person_name'>): string {
  return `${s.person_kind}:${s.person_name}`;
}

export function opcionesDeSanciones(sanciones: readonly SancionDeGrupo[]): OpcionesDeSanciones {
  const jornadas = new Set<number>();
  const personas = new Map<string, PersonaSancionada>();
  for (const s of sanciones) {
    if (s.round !== null) jornadas.add(s.round);
    const clave = claveDePersona(s);
    if (!personas.has(clave))
      personas.set(clave, { clave, nombre: s.person_name, tipo: s.person_kind });
  }
  return {
    jornadas: [...jornadas].sort((a, b) => a - b),
    personas: [...personas.values()].sort(
      (a, b) =>
        a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }) ||
        a.tipo.localeCompare(b.tipo),
    ),
  };
}

/** null en un filtro = «Todas». */
export type FiltroDeSanciones = { jornada: number | null; persona: string | null };

export function filtrarSanciones(
  sanciones: readonly SancionDeGrupo[],
  filtro: FiltroDeSanciones,
): SancionDeGrupo[] {
  return sanciones.filter(
    (s) =>
      (filtro.jornada === null || s.round === filtro.jornada) &&
      (filtro.persona === null || claveDePersona(s) === filtro.persona),
  );
}
