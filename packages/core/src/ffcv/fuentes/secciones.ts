/**
 * Las secciones del portal federado, en el orden en que las pinta la pantalla.
 * Decisión de Jose (19-12-2026): cada una con su botón de descarga.
 */
export const SECCIONES_FFCV = [
  'partidos',
  'resultados',
  'clasificaciones',
  'horarios',
  'campos',
  'sanciones',
] as const;

export type SeccionFfcv = (typeof SECCIONES_FFCV)[number];
