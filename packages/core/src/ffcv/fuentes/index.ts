/**
 * El AJUSTE de la fuente. Decisión de Jose (19-12-2026): «el cambio de fuente debe ser un
 * ajuste, no reescribir nada». Quien importa pide `crearFuente(id, config)` con el id que
 * diga la configuración y no vuelve a saber cuál le ha tocado.
 */

import type { FfcvConfig } from '../client';
import { crearFuenteApiFfcv } from './api-ffcv';
import type { FuenteFfcv, FuenteFfcvId } from './fuente';
import { crearFuenteWebClub, type ConfigWebClub } from './web-club';

export type ConfigFuentes = {
  /** Sin ella, `web_club` no se puede crear: la web es de cada club. */
  webClub?: ConfigWebClub;
  api?: FfcvConfig;
};

export function crearFuente(
  id: FuenteFfcvId,
  cfg: ConfigFuentes,
): { ok: true; fuente: FuenteFfcv } | { ok: false; motivo: 'sin_web_del_club' } {
  switch (id) {
    case 'web_club':
      if (!cfg.webClub) return { ok: false, motivo: 'sin_web_del_club' };
      return { ok: true, fuente: crearFuenteWebClub(cfg.webClub) };
    case 'api_ffcv':
      return { ok: true, fuente: crearFuenteApiFfcv(cfg.api) };
  }
}

export { SECCIONES_FFCV } from './secciones';
export type { SeccionFfcv } from './secciones';
export {
  FUENTES_FFCV,
  cubreSeccion,
  esDescanso,
  filtrarPendientes,
  jornadaSiguiente,
} from './fuente';
export type {
  AlcanceLectura,
  EquipoDeFuente,
  FuenteFfcv,
  FuenteFfcvId,
  LecturaDeEquipo,
  PartidoLeido,
} from './fuente';
export {
  SECCIONES_WEB_CLUB,
  crearFuenteWebClub,
  extraerFixtures,
  leerFixturesWebClub,
  mapearPartidoWeb,
  payloadDeNext,
  repartirPorEquipo,
} from './web-club';
export type { ConfigWebClub, PartidoWebCrudo } from './web-club';
export { SECCIONES_API_FFCV, crearFuenteApiFfcv, jornadaSiguienteDelGrupo } from './api-ffcv';
