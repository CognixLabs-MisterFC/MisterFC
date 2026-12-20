import type { Database } from '../supabase/types';

type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

/**
 * COMPETICIÓN — lo que pintan las pantallas, calculado sin tocar la base.
 *
 * Los datos son los de los grupos de la FFCV (`ffcv_group_*`, migración 20261136000000):
 * una copia COMPARTIDA por grupo, no por club. Aquí no se calcula ninguna clasificación:
 * se enseña tal cual vino. Lo único que se decide es QUÉ fila es la nuestra, y eso va
 * SIEMPRE por el código FFCV del equipo, nunca por el nombre (un nombre se repite entre
 * filiales y cambia de grafía de una temporada a otra).
 */

export type PartidoDeGrupo = Pick<
  Tables<'ffcv_group_matches'>,
  | 'id'
  | 'acta_code'
  | 'round'
  | 'match_date'
  | 'kickoff_time'
  | 'home_team_code'
  | 'home_team_name'
  | 'away_team_code'
  | 'away_team_name'
  | 'home_goals'
  | 'away_goals'
  | 'status'
>;

export type FilaDeClasificacion = Pick<
  Tables<'ffcv_group_standings'>,
  | 'position'
  | 'team_code'
  | 'team_name'
  | 'played'
  | 'won'
  | 'drawn'
  | 'lost'
  | 'goals_for'
  | 'goals_against'
  | 'points'
>;

export type SancionDeGrupo = Pick<
  Tables<'ffcv_group_sanctions'>,
  | 'id'
  | 'team_code'
  | 'person_kind'
  | 'person_name'
  | 'sanctioned_on'
  | 'matches_banned'
  | 'reason'
  | 'round'
>;

/** El grupo de la FFCV en el que juega un equipo: los tres códigos juntos. */
export type UbicacionDeGrupo = {
  seasonCode: string;
  competitionCode: string;
  groupCode: string;
};

/** Un equipo del club, tal como lo necesita Competición. */
export type EquipoDeCompeticion = {
  teamId: string;
  nombre: string;
  /** `teams.ffcv_team_code`; null si el equipo no está vinculado a la FFCV. */
  codigo: string | null;
  /** null si le falta alguno de los tres códigos del grupo. */
  ubicacion: UbicacionDeGrupo | null;
};

export type Signo = 'G' | 'E' | 'P';

/** Un partido jugado visto desde uno de los dos equipos. */
export type ResultadoDelEquipo = {
  acta: string;
  jornada: number;
  fecha: string | null;
  enCasa: boolean;
  rival: string;
  golesAFavor: number;
  golesEnContra: number;
  signo: Signo;
};

/**
 * Por qué un equipo no tiene datos que enseñar, o que sí los tiene.
 * - `sin_vincular`: el equipo no tiene código FFCV, o le falta el grupo.
 * - `sin_datos`: está vinculado, pero de su grupo no se ha descargado nada todavía.
 * - `con_datos`: hay grupo descargado (aunque la fila del equipo pueda faltar).
 */
export type EstadoDeCompeticion = 'sin_vincular' | 'sin_datos' | 'con_datos';

export type FilaDelIndice = {
  teamId: string;
  nombre: string;
  estado: EstadoDeCompeticion;
  posicion: number | null;
  puntos: number | null;
  ultimo: ResultadoDelEquipo | null;
};

export type FilaDeClasificacionVista = FilaDeClasificacion & {
  /** true solo en la fila cuyo `team_code` es el código del equipo. */
  esEste: boolean;
};

export type PartidoVista = PartidoDeGrupo & {
  /** true si el equipo juega este partido (de local o de visitante), por código. */
  esDelEquipo: boolean;
};

export type JornadaVista = { jornada: number; partidos: PartidoVista[] };

export type VistaDelEquipo = {
  equipo: EquipoDeCompeticion;
  estado: EstadoDeCompeticion;
  clasificacion: FilaDeClasificacionVista[];
  jornadas: JornadaVista[];
  sanciones: SancionDeGrupo[];
};

/** Los tres códigos del grupo como una sola clave, para cruzar equipos y grupos. */
export function claveDeGrupo(u: UbicacionDeGrupo): string {
  return `${u.seasonCode}/${u.competitionCode}/${u.groupCode}`;
}

/**
 * El partido, contado desde el equipo `codigo`. Null si el partido no está jugado,
 * no tiene los goles o el equipo no lo juega.
 */
export function resultadoDelEquipo(
  partido: PartidoDeGrupo,
  codigo: string,
): ResultadoDelEquipo | null {
  if (partido.status !== 'jugado') return null;
  if (partido.home_goals === null || partido.away_goals === null) return null;
  const enCasa = partido.home_team_code === codigo;
  if (!enCasa && partido.away_team_code !== codigo) return null;
  const golesAFavor = enCasa ? partido.home_goals : partido.away_goals;
  const golesEnContra = enCasa ? partido.away_goals : partido.home_goals;
  return {
    acta: partido.acta_code,
    jornada: partido.round,
    fecha: partido.match_date,
    enCasa,
    rival: enCasa ? partido.away_team_name : partido.home_team_name,
    golesAFavor,
    golesEnContra,
    signo: golesAFavor > golesEnContra ? 'G' : golesAFavor === golesEnContra ? 'E' : 'P',
  };
}

/**
 * El último partido JUGADO del equipo. Manda la fecha (un aplazado de la jornada 5 que
 * se juega después de la 12 es el último); a igualdad de fecha, o sin fecha en alguno
 * de los dos, la jornada más alta. Un partido sin fecha va detrás de uno con fecha.
 */
export function ultimoResultado(
  partidos: readonly PartidoDeGrupo[],
  codigo: string,
): ResultadoDelEquipo | null {
  let mejor: ResultadoDelEquipo | null = null;
  for (const p of partidos) {
    const r = resultadoDelEquipo(p, codigo);
    if (r && (mejor === null || esPosterior(r, mejor))) mejor = r;
  }
  return mejor;
}

function esPosterior(a: ResultadoDelEquipo, b: ResultadoDelEquipo): boolean {
  if (a.fecha !== null && b.fecha === null) return true;
  if (a.fecha === null && b.fecha !== null) return false;
  if (a.fecha !== null && b.fecha !== null && a.fecha !== b.fecha) return a.fecha > b.fecha;
  return a.jornada > b.jornada;
}

/**
 * Una fila del índice. `grupo` es lo descargado del grupo del equipo, o null si no hay
 * grupo descargado. La posición y los puntos salen de la fila de la clasificación con
 * el código del equipo; si no está, quedan a null (no se inventa un cero).
 */
export function filaDelIndice(
  equipo: EquipoDeCompeticion,
  grupo: {
    clasificacion: readonly FilaDeClasificacion[];
    partidos: readonly PartidoDeGrupo[];
  } | null,
): FilaDelIndice {
  const base = { teamId: equipo.teamId, nombre: equipo.nombre };
  if (equipo.codigo === null || equipo.ubicacion === null) {
    return { ...base, estado: 'sin_vincular', posicion: null, puntos: null, ultimo: null };
  }
  if (grupo === null) {
    return { ...base, estado: 'sin_datos', posicion: null, puntos: null, ultimo: null };
  }
  const fila = grupo.clasificacion.find((f) => f.team_code === equipo.codigo) ?? null;
  return {
    ...base,
    estado: 'con_datos',
    posicion: fila?.position ?? null,
    puntos: fila?.points ?? null,
    ultimo: ultimoResultado(grupo.partidos, equipo.codigo),
  };
}

/**
 * La pantalla de un equipo: la clasificación con su fila marcada, los partidos del
 * grupo jornada a jornada y SUS sanciones (las de otros equipos del grupo no se
 * enseñan aunque estén guardadas).
 */
export function vistaDelEquipo(
  equipo: EquipoDeCompeticion,
  grupo: {
    clasificacion: readonly FilaDeClasificacion[];
    partidos: readonly PartidoDeGrupo[];
    sanciones: readonly SancionDeGrupo[];
  } | null,
): VistaDelEquipo {
  const codigo = equipo.codigo;
  if (codigo === null || equipo.ubicacion === null || grupo === null) {
    return {
      equipo,
      estado: codigo === null || equipo.ubicacion === null ? 'sin_vincular' : 'sin_datos',
      clasificacion: [],
      jornadas: [],
      sanciones: [],
    };
  }

  const clasificacion = [...grupo.clasificacion]
    .sort((a, b) => a.position - b.position)
    .map((f) => ({ ...f, esEste: f.team_code === codigo }));

  const porJornada = new Map<number, PartidoVista[]>();
  for (const p of grupo.partidos) {
    const lista = porJornada.get(p.round) ?? [];
    lista.push({
      ...p,
      esDelEquipo: p.home_team_code === codigo || p.away_team_code === codigo,
    });
    porJornada.set(p.round, lista);
  }
  const jornadas = [...porJornada.entries()]
    .sort(([a], [b]) => a - b)
    .map(([jornada, partidos]) => ({ jornada, partidos: partidos.sort(ordenDentroDeJornada) }));

  const sanciones = grupo.sanciones.filter((s) => s.team_code === codigo).sort(ordenDeSanciones);

  return { equipo, estado: 'con_datos', clasificacion, jornadas, sanciones };
}

/** Por fecha y hora (sin fecha, al final) y, a igualdad, por acta. */
function ordenDentroDeJornada(a: PartidoDeGrupo, b: PartidoDeGrupo): number {
  const fa = `${a.match_date ?? '9999-12-31'}T${a.kickoff_time ?? '99:99'}`;
  const fb = `${b.match_date ?? '9999-12-31'}T${b.kickoff_time ?? '99:99'}`;
  if (fa !== fb) return fa < fb ? -1 : 1;
  return a.acta_code.localeCompare(b.acta_code);
}

/** La más reciente primero (sin fecha, al final) y, a igualdad, por nombre. */
function ordenDeSanciones(a: SancionDeGrupo, b: SancionDeGrupo): number {
  if (a.sanctioned_on !== b.sanctioned_on) {
    if (a.sanctioned_on === null) return 1;
    if (b.sanctioned_on === null) return -1;
    return a.sanctioned_on > b.sanctioned_on ? -1 : 1;
  }
  return a.person_name.localeCompare(b.person_name, 'es', { sensitivity: 'base' });
}
