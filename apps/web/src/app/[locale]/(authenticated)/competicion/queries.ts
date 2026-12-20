import {
  createSupabaseServerClient,
  getActiveSeasonLabelFromClient,
  leerIndiceDeCompeticionFromClient,
  leerVistaDeEquipoFromClient,
  type FilaDelIndice,
  type LecturaDeCompeticion,
  type VistaDelEquipo,
} from '@misterfc/core';
import { createCookieAdapter } from '@/lib/supabase-cookies';

/**
 * Competición — la carga de las dos pantallas. Wrappers que construyen el cliente RLS y
 * delegan en core; los usan también las pantallas del seguidor (/spectator/competicion).
 * La RLS de los grupos deja leer a cualquier miembro o seguidor del club.
 */
export async function loadIndiceCompeticion(
  clubId: string,
): Promise<LecturaDeCompeticion<FilaDelIndice[]>> {
  const supabase = createSupabaseServerClient(await createCookieAdapter());
  const season = await getActiveSeasonLabelFromClient(supabase, clubId);
  return leerIndiceDeCompeticionFromClient(supabase, { clubId, season });
}

export async function loadVistaCompeticion(
  clubId: string,
  teamId: string,
): Promise<LecturaDeCompeticion<VistaDelEquipo>> {
  const supabase = createSupabaseServerClient(await createCookieAdapter());
  return leerVistaDeEquipoFromClient(supabase, { clubId, teamId });
}
