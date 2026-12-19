'use server';

import { revalidatePath } from 'next/cache';
import {
  FUENTES_FFCV,
  createSupabaseServerClient,
  getCurrentUserFromClient,
  normalizarWebDelClub,
} from '@misterfc/core';
import { createCookieAdapter } from '@/lib/supabase-cookies';

export type GuardarFuenteError =
  | 'unauthorized'
  | 'forbidden'
  | 'invalid'
  | 'invalid_url'
  | 'failed';

/**
 * Guarda la fuente del club en `ffcv_club_sources`. Decisión de Jose (19-12-2026): «el
 * cambio de fuente debe ser un ajuste»; esto es ese ajuste.
 *
 * Solo superadmin: se pregunta `is_superadmin()` aquí, y la RLS de la tabla lo vuelve a
 * exigir (`using/with check (public.is_superadmin())`). La web se guarda como ORIGEN
 * (`normalizarWebDelClub`), que es lo que pide el CHECK de la tabla.
 *
 * La web se conserva aunque se pase a la API: así volver a la web es otro ajuste y no
 * obliga a recordar la dirección.
 */
export async function guardarFuenteFfcv(
  clubId: string,
  source: string,
  web: string,
): Promise<{ ok: true } | { ok: false; error: GuardarFuenteError }> {
  const supabase = createSupabaseServerClient(await createCookieAdapter());
  const user = await getCurrentUserFromClient(supabase);
  if (!user) return { ok: false, error: 'unauthorized' };
  const { data: esSuper } = await supabase.rpc('is_superadmin');
  if (esSuper !== true) return { ok: false, error: 'forbidden' };

  if (!(FUENTES_FFCV as readonly string[]).includes(source)) return { ok: false, error: 'invalid' };
  const fuente = source as (typeof FUENTES_FFCV)[number];

  const texto = web.trim();
  const webBaseUrl = texto === '' ? null : normalizarWebDelClub(texto);
  if (texto !== '' && webBaseUrl === null) return { ok: false, error: 'invalid_url' };
  if (fuente === 'web_club' && webBaseUrl === null) return { ok: false, error: 'invalid_url' };

  const { error } = await supabase.from('ffcv_club_sources').upsert({
    club_id: clubId,
    source: fuente,
    web_base_url: webBaseUrl,
    updated_at: new Date().toISOString(),
    updated_by: user.id,
  });
  if (error) return { ok: false, error: 'failed' };

  revalidatePath('/[locale]/platform/ffcv', 'page');
  return { ok: true };
}
