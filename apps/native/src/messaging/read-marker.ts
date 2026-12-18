/**
 * Punto 9 de la ronda de pruebas (18-12-2026): un mensaje leído seguía con el círculo
 * verde de «no leído». Las tres pantallas de hilo (1:1 de familia, grupo de equipo,
 * 1:1 entre staff) marcaban leído solo al MONTARSE, y son rutas de pestaña ocultas
 * que no se desmontan al salir: volver al mismo hilo no volvía a marcar, y lo que
 * llegaba por el polling con el hilo abierto tampoco. Además el `ok` de la escritura
 * no se miraba.
 *
 * Lo PURO de la regla, para poder probarlo sin React: se marca cuando la pantalla
 * está DELANTE y con red, y hay algo que aún no se ha marcado —la primera vez que se
 * enfoca, o un mensaje último distinto del de la última marca buena—. Si la
 * escritura falla, no cuenta como marcada: se reintenta en el siguiente estado.
 */
export type ReadMarkerState = {
  /** La pantalla está delante (enfocada) y la app en primer plano. */
  focused: boolean;
  online: boolean;
  /** Id del último mensaje del hilo (null si no hay ninguno o aún no ha cargado). */
  latestId: string | null;
};

export type MarkRead = () => Promise<{ ok: boolean }>;

export type ReadMarker = {
  /**
   * Lo llama el hook en cada cambio de estado, con la escritura que marca ESTE hilo
   * (cambia con el hilo; se usa la última).
   */
  update(state: ReadMarkerState, mark: MarkRead): void;
};

export function createReadMarker(onMarked: () => void): ReadMarker {
  /** Último mensaje cubierto por una marca BUENA; `undefined` = nada marcado en este foco. */
  let markedLatest: string | null | undefined;
  let inFlight = false;
  let last: ReadMarkerState = { focused: false, online: false, latestId: null };
  let mark: MarkRead = () => Promise.resolve({ ok: false });

  const evaluate = () => {
    const state = last;
    if (!state.focused || !state.online || inFlight) return;
    if (markedLatest !== undefined && markedLatest === state.latestId) return;
    inFlight = true;
    const target = state.latestId;
    let ok = false;
    mark()
      .then((res) => {
        ok = res.ok;
        if (ok) {
          markedLatest = target;
          onMarked();
        }
      })
      .catch(() => undefined)
      .finally(() => {
        inFlight = false;
        // Lo que llegó mientras se marcaba (otro mensaje) se marca ahora; un fallo
        // NO se reintenta en bucle: espera al siguiente cambio de estado.
        if (ok) evaluate();
      });
  };

  return {
    update(state, nextMark) {
      mark = nextMark;
      // Al salir de la pantalla se olvida la marca: volver a ella vuelve a marcar,
      // porque en medio han podido llegar mensajes que esta pantalla no ha cargado.
      if (!state.focused) markedLatest = undefined;
      last = state;
      evaluate();
    },
  };
}
