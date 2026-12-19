/**
 * Portal federado, viaje 1: abre la descarga de una sección (fila en `ffcv_sync_runs`) y
 * devuelve los equipos en lotes.
 *
 * La lógica y la puerta viven en `@/lib/ffcv-importar`; esto solo traduce HTTP.
 */

import { NextResponse } from 'next/server';
import { iniciarDescarga, statusDeError } from '@/lib/ffcv-importar';

export const runtime = 'nodejs';
/**
 * Por la API un equipo son ~29 llamadas a la FFCV a 60/min, unos 35 s, y el techo por
 * defecto son 15 s. 300 s es el máximo del plan Pro.
 */
export const maxDuration = 300;

export async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  const cuerpo = (raw ?? {}) as Record<string, unknown>;
  const r = await iniciarDescarga({
    clubId: cuerpo.clubId,
    seccion: cuerpo.seccion,
    alcance: cuerpo.alcance,
  });
  if (!r.ok) {
    return NextResponse.json(
      { error: r.error, detalle: r.detalle ?? null },
      { status: statusDeError(r.error) },
    );
  }
  return NextResponse.json({ ok: true, ...r.inicio });
}
