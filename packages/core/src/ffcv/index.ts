export {
  FFCV_BASE,
  FFCV_CABECERA_TOKEN,
  FFCV_ESPERA_429_MS,
  FFCV_ESPERA_MAX_MS,
  FFCV_ESPERA_MS,
  FFCV_INTENTOS,
  FFCV_INTENTOS_429,
  FFCV_POR_MINUTO,
  FFCV_TIEMPO_MAX_MS,
  FFCV_VENTANA_MS,
  crearMarcapasos,
  describirFallo,
  esperaDeIntento,
  leerToken,
  motivoDeDegradacion,
  motivoDeRechazo,
  pedirJson,
} from './client';
export type {
  FfcvAhora,
  FfcvConfig,
  FfcvEspera,
  FfcvFallo,
  FfcvResultado,
  Marcapasos,
} from './client';
export { aIsoUtc, partirFecha, partirHora } from './fecha';
export {
  FFCV_CAMPOS_MAX_PAGINAS,
  FFCV_CAMPOS_POR_PAGINA,
  componerDireccion,
  descargarCatalogoCampos,
  direccionDeMapa,
  direccionDelCampoPropio,
  direccionesConCampoPropio,
  direccionEnCatalogo,
  leerDatosCampo,
  mapaDeDirecciones,
} from './campos';
export {
  HORA_DE_RELLENO,
  leerCalendarioDeEquipo,
  leerFichaEquipo,
  leerJornadas,
  leerPartidosDeJornada,
  limpiarNombreEquipo,
  mapearPartido,
  resolverUbicacion,
} from './calendario';
export type { CalendarioFfcv } from './calendario';
export type {
  CampoCrudo,
  CompeticionCruda,
  DireccionCampo,
  EquipoDeClubCrudo,
  FfcvFetch,
  GrupoCrudo,
  JornadaCruda,
  PartidoCrudo,
  PartidoFfcv,
  UbicacionCompetitiva,
  VerEquipoCrudo,
} from './types';
export { CAMPO_MAX, RIVAL_MAX, TITULO_MAX, tituloDePartido } from './titulo';
export {
  JORNADA_MAX,
  JORNADA_MIN,
  COLUMNAS_DE_LA_FFCV,
  filaDeEvento,
  prepararImportacionFromClient,
  leerEquiposDelClubFromClient,
  revisarPartido,
  veredictoDeEquipo,
  veredictoDeRespuesta,
} from './importar';
export type {
  ColumnaDeLaFfcv,
  EquipoParaImportar,
  EventoExistente,
  PartidoCambiado,
  EquiposDelClub,
  PartidoOmitido,
  PreparacionFfcv,
  ResumenEquipo,
  VeredictoEquipo,
} from './importar';

export * from './fuentes/index';

export {
  COLUMNAS_DE_LA_SECCION,
  CUBRE_DE_LA_FUENTE,
  INTERRUMPIDA_TRAS_MS,
  NOCHE_PROGRAMADA,
  SECCIONES_QUE_ESCRIBEN,
  SECCION_DA_DE_ALTA,
  SOLO_POR_JUGAR,
  aplicarPartidosFromClient,
  cambiosDelParche,
  esSeccionQueEscribe,
  estadoFinal,
  estadoParaPintar,
  normalizarWebDelClub,
  parcheDeLaFuente,
  proximaProgramada,
  seccionEjecutable,
  sincronizarLoteFromClient,
  sumaDelLote,
} from './portal';
export type {
  EstadoDeDescarga,
  OpcionesAplicar,
  ResumenSincronizacion,
  SeccionQueEscribe,
} from './portal';

export { permisoImportarFfcv } from './permiso';
export type { ActorFfcv, PermisoFfcv } from './permiso';
