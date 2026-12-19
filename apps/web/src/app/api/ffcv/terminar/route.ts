/**
 * Portal federado, último viaje: cierra la descarga con su estado (ok, partial o failed).
 *
 * La lógica y la puerta viven en `@/lib/ffcv-importar`; esto solo traduce HTTP.
 */

import { NextResponse } from 'next/server';
import { terminarDescarga, statusDeError } from '@/lib/ffcv-importar';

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
  const r = await terminarDescarga({ runId: cuerpo.runId, sinRespuesta: cuerpo.sinRespuesta });
  if (!r.ok) {
    return NextResponse.json(
      { error: r.error, detalle: r.detalle ?? null },
      { status: statusDeError(r.error) },
    );
  }
  return NextResponse.json({ ok: true });
}
