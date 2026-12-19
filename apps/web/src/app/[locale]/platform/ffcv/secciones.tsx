'use client';

/**
 * Las seis secciones del portal federado, cada una con su botón (decisión de Jose,
 * 19-12-2026). Las que la fuente activa no cubre se pintan, apagadas y diciendo por qué.
 *
 * El navegador manda la descarga: `iniciar`, un `lote` tras otro y `terminar` (ver
 * `@/lib/ffcv-importar`). `terminar` se llama SIEMPRE que hubo `iniciar`, también si un
 * lote falla o no contesta: si no, la fila se quedaría «en curso» hasta que caducara.
 */

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { describirFallo, type FfcvFallo } from '@misterfc/core';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

export type SeccionId =
  | 'partidos'
  | 'resultados'
  | 'clasificaciones'
  | 'horarios'
  | 'campos'
  | 'sanciones';

export type SeccionVista = {
  id: SeccionId;
  /** ¿La fuente activa la cubre y hay algo que escribir? */
  cubierta: boolean;
  /** La última descarga, ya con su estado para pintar y sus fechas formateadas. */
  ultima: {
    estado: 'running' | 'ok' | 'partial' | 'failed' | 'interrumpida';
    cuando: string;
    creados: number;
    actualizados: number;
    iguales: number;
    omitidos: number;
    equiposMal: number;
  } | null;
  /** «noche del domingo 20 al lunes 21», o null si no tiene frecuencia. */
  proxima: { desde: string; hasta: string } | null;
};

type Resumen = {
  teamId: string;
  nombre: string;
  leidos: number;
  creados: number;
  yaEstaban: number;
  actualizados: { acta: string; cambios: string[] }[];
  omitidos: { acta: string; motivo: string }[];
  jugadosSinTocar: number;
  fallo: FfcvFallo | null;
};
type Equipo = { teamId: string; nombre: string };
type Fila =
  | { estado: 'pendiente' | 'yendo'; equipo: Equipo }
  | { estado: 'hecho'; equipo: Equipo; resumen: Resumen }
  | { estado: 'roto'; equipo: Equipo; detalle: string };

type Respuesta = { status: number; cuerpo: Record<string, unknown> | null };

/** `text()` y no `json()`: una página de error de Vercel no es JSON y `json()` lanza. */
async function pedir(ruta: string, cuerpo: unknown): Promise<Respuesta | null> {
  try {
    const res = await fetch(ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    const texto = await res.text();
    try {
      const json = JSON.parse(texto) as unknown;
      return {
        status: res.status,
        cuerpo:
          json !== null && typeof json === 'object' ? (json as Record<string, unknown>) : null,
      };
    } catch {
      return { status: res.status, cuerpo: null };
    }
  } catch {
    return null;
  }
}

export function SeccionesFfcv({
  clubId,
  hayFuente,
  secciones,
}: {
  clubId: string;
  hayFuente: boolean;
  secciones: SeccionVista[];
}) {
  const t = useTranslations('platform.ffcv');
  const router = useRouter();
  const [enCurso, setEnCurso] = useState<SeccionId | null>(null);
  const [panel, setPanel] = useState<{
    seccion: SeccionId;
    fase: 'preparando' | 'descargando' | 'fin';
    filas: Fila[];
    saltados: Equipo[];
    error: string | null;
    avisoRegistro: boolean;
  } | null>(null);

  // Aviso de salida mientras corre: cerrar deja la descarga a medias (no rompe nada).
  useEffect(() => {
    if (enCurso === null) return;
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [enCurso]);

  const textoError = useCallback(
    (r: Respuesta | null): string => {
      if (r === null) return t('errors.red');
      const clave = typeof r.cuerpo?.error === 'string' ? r.cuerpo.error : null;
      if (clave === null) return t('errors.servidor', { status: r.status });
      const detalle = typeof r.cuerpo?.detalle === 'string' ? ` (${r.cuerpo.detalle})` : '';
      return t(`errors.${clave}`) + detalle;
    },
    [t],
  );

  const descargar = useCallback(
    async (seccion: SeccionId, alcance: 'pendientes' | 'temporada') => {
      setEnCurso(seccion);
      setPanel({
        seccion,
        fase: 'preparando',
        filas: [],
        saltados: [],
        error: null,
        avisoRegistro: false,
      });
      // Para poder cerrar la fila también si algo lanza a mitad.
      let runId: string | null = null;
      let total = 0;
      let contestados = 0;
      let terminado = false;
      try {
        const ini = await pedir('/api/ffcv/iniciar', { clubId, seccion, alcance });
        if (!ini || ini.status !== 200 || ini.cuerpo?.ok !== true) {
          setPanel((p) => p && { ...p, fase: 'fin', error: textoError(ini) });
          return;
        }
        runId = String(ini.cuerpo.runId);
        const lotes = (ini.cuerpo.lotes ?? []) as Equipo[][];
        total = lotes.reduce((n, l) => n + l.length, 0);
        const direcciones = (ini.cuerpo.direcciones ?? null) as Record<string, string> | null;
        setPanel(
          (p) =>
            p && {
              ...p,
              fase: 'descargando',
              saltados: (ini.cuerpo?.saltados ?? []) as Equipo[],
              filas: lotes.flat().map((equipo) => ({ estado: 'pendiente', equipo })),
            },
        );

        let sinRespuesta = 0;
        for (const lote of lotes) {
          const ids = new Set(lote.map((e) => e.teamId));
          setPanel(
            (p) =>
              p && {
                ...p,
                filas: p.filas.map((f) =>
                  ids.has(f.equipo.teamId) ? { estado: 'yendo', equipo: f.equipo } : f,
                ),
              },
          );
          const r = await pedir('/api/ffcv/lote', { runId, teamIds: [...ids], direcciones });
          if (!r || r.status !== 200 || r.cuerpo?.ok !== true) {
            // El lote no ha sumado nada en la fila: se cuenta aparte para `terminar`.
            sinRespuesta += lote.length;
            const detalle = textoError(r);
            setPanel(
              (p) =>
                p && {
                  ...p,
                  filas: p.filas.map((f) =>
                    ids.has(f.equipo.teamId) ? { estado: 'roto', equipo: f.equipo, detalle } : f,
                  ),
                },
            );
            continue;
          }
          contestados += lote.length;
          const resumenes = (r.cuerpo.resumenes ?? []) as Resumen[];
          const registro = r.cuerpo.registro === true;
          setPanel(
            (p) =>
              p && {
                ...p,
                avisoRegistro: p.avisoRegistro || !registro,
                filas: p.filas.map((f) => {
                  const res = resumenes.find((x) => x.teamId === f.equipo.teamId);
                  if (!res) return f;
                  return res.fallo
                    ? { estado: 'roto', equipo: f.equipo, detalle: describirFallo(res.fallo) }
                    : { estado: 'hecho', equipo: f.equipo, resumen: res };
                }),
              },
          );
        }

        terminado = true;
        const fin = await pedir('/api/ffcv/terminar', { runId, sinRespuesta });
        setPanel(
          (p) =>
            p && {
              ...p,
              fase: 'fin',
              error: fin && fin.status === 200 ? null : textoError(fin),
            },
        );
      } catch {
        // Un cuerpo con forma inesperada puede lanzar. Ni el botón ni la fila pueden
        // quedarse «en curso»: lo que no contestó se cierra como sin respuesta.
        if (runId !== null && !terminado) {
          await pedir('/api/ffcv/terminar', {
            runId,
            sinRespuesta: Math.max(0, total - contestados),
          });
        }
        setPanel((p) => p && { ...p, fase: 'fin', error: t('errors.servidor', { status: 0 }) });
      } finally {
        setEnCurso(null);
        router.refresh();
      }
    },
    [clubId, router, t, textoError],
  );

  return (
    <ul className="flex flex-col gap-3">
      {secciones.map((s) => {
        const apagada = !hayFuente || !s.cubierta;
        const ocupado = enCurso !== null;
        return (
          <li key={s.id} className="rounded-md border border-border bg-card/40 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h3 className="font-semibold">{t(`secciones.${s.id}.title`)}</h3>
                <p className="text-sm text-muted-foreground">{t(`secciones.${s.id}.desc`)}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {s.ultima
                    ? t('ultima.label', {
                        cuando: s.ultima.cuando,
                        estado: t(`estado.${s.ultima.estado}`),
                      })
                    : t('ultima.nunca')}
                  {s.ultima &&
                    s.ultima.estado !== 'running' &&
                    ` · ${t('ultima.cifras', {
                      creados: s.ultima.creados,
                      actualizados: s.ultima.actualizados,
                      iguales: s.ultima.iguales,
                      omitidos: s.ultima.omitidos,
                    })}`}
                  {s.ultima &&
                    s.ultima.equiposMal > 0 &&
                    ` · ${t('ultima.equipos_mal', { n: s.ultima.equiposMal })}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.proxima ? t('proxima.label', s.proxima) : t('proxima.sin')}
                </p>
                {apagada && (
                  <p className="mt-1 text-xs text-amber-400">
                    {hayFuente ? t('no_cubierta') : t('sin_fuente_seccion')}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={apagada || ocupado}
                  onClick={() => void descargar(s.id, 'pendientes')}
                >
                  {enCurso === s.id && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {t('boton.descargar')}
                </Button>
                {s.id === 'partidos' && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={apagada || ocupado}
                    onClick={() => void descargar(s.id, 'temporada')}
                  >
                    {t('boton.temporada')}
                  </Button>
                )}
              </div>
            </div>

            {panel?.seccion === s.id && (
              <div className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
                {panel.fase === 'preparando' && (
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    {t('progreso.preparando')}
                  </p>
                )}
                <ul className="space-y-1">
                  {panel.filas.map((f) => (
                    <li key={f.equipo.teamId} className="flex items-start gap-2">
                      {f.estado === 'yendo' && (
                        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
                      )}
                      {f.estado === 'hecho' && (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                      )}
                      {f.estado === 'roto' && (
                        <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                      )}
                      {f.estado === 'pendiente' && <span className="mt-0.5 size-4 shrink-0" />}
                      <span className="min-w-0">
                        <span className="font-medium">{f.equipo.nombre}</span>
                        {f.estado === 'hecho' && (
                          <span className="text-muted-foreground">
                            {' · '}
                            {t('progreso.equipo_hecho', {
                              leidos: f.resumen.leidos,
                              creados: f.resumen.creados,
                              actualizados: f.resumen.actualizados.length,
                              iguales: f.resumen.yaEstaban,
                            })}
                            {f.resumen.jugadosSinTocar > 0 &&
                              ` · ${t('progreso.equipo_jugados', { n: f.resumen.jugadosSinTocar })}`}
                            {f.resumen.omitidos.length > 0 &&
                              ` · ${t('progreso.equipo_omitidos', { n: f.resumen.omitidos.length })}`}
                          </span>
                        )}
                        {f.estado === 'roto' && (
                          <span className="text-destructive">
                            {' · '}
                            {f.detalle}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                {panel.saltados.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t('progreso.saltados', {
                      equipos: panel.saltados.map((e) => e.nombre).join(', '),
                    })}
                  </p>
                )}
                {panel.avisoRegistro && (
                  <p className="text-xs text-amber-400">{t('progreso.aviso_registro')}</p>
                )}
                {panel.error !== null && <p className="text-destructive">{panel.error}</p>}
                {panel.fase === 'fin' && panel.error === null && (
                  <p className="text-muted-foreground">{t('progreso.fin')}</p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
