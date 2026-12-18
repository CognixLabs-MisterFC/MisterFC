import { describe, expect, it, vi } from 'vitest';
import { createReadMarker, type ReadMarkerState } from './read-marker';

/** Deja correr las promesas pendientes (mark → then → finally). */
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(results: boolean[] = []) {
  const mark = vi.fn(async () => ({ ok: results.length > 0 ? results.shift()! : true }));
  const onMarked = vi.fn();
  const inner = createReadMarker(onMarked);
  const marker = { update: (state: ReadMarkerState) => inner.update(state, mark) };
  return { mark, onMarked, marker };
}

const S = (s: Partial<ReadMarkerState>): ReadMarkerState => ({
  focused: true,
  online: true,
  latestId: 'm1',
  ...s,
});

describe('marcar leído mientras el hilo está delante', () => {
  it('al enfocar marca una vez, y repetir el mismo estado no vuelve a marcar', async () => {
    const { mark, onMarked, marker } = setup();
    marker.update(S({}));
    await flush();
    marker.update(S({}));
    await flush();
    expect(mark).toHaveBeenCalledTimes(1);
    expect(onMarked).toHaveBeenCalledTimes(1);
  });

  it('VOLVER al mismo hilo (la pantalla no se desmonta) vuelve a marcar', async () => {
    const { mark, marker } = setup();
    marker.update(S({}));
    await flush();
    marker.update(S({ focused: false }));
    marker.update(S({}));
    await flush();
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it('un mensaje nuevo con el hilo delante se marca', async () => {
    const { mark, marker } = setup();
    marker.update(S({}));
    await flush();
    marker.update(S({ latestId: 'm2' }));
    await flush();
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it('fuera de la pantalla no marca, aunque lleguen mensajes', async () => {
    const { mark, marker } = setup();
    marker.update(S({ focused: false }));
    marker.update(S({ focused: false, latestId: 'm2' }));
    await flush();
    expect(mark).not.toHaveBeenCalled();
  });

  it('sin red no marca; al volver la red, sí', async () => {
    const { mark, marker } = setup();
    marker.update(S({ online: false }));
    await flush();
    expect(mark).not.toHaveBeenCalled();
    marker.update(S({}));
    await flush();
    expect(mark).toHaveBeenCalledTimes(1);
  });

  it('una escritura que falla no cuenta como marcada: se reintenta en el siguiente estado, sin bucle', async () => {
    const { mark, onMarked, marker } = setup([false, true]);
    marker.update(S({}));
    await flush();
    await flush();
    expect(mark).toHaveBeenCalledTimes(1);
    expect(onMarked).not.toHaveBeenCalled();
    marker.update(S({ online: false }));
    marker.update(S({}));
    await flush();
    expect(mark).toHaveBeenCalledTimes(2);
    expect(onMarked).toHaveBeenCalledTimes(1);
  });

  it('un fallo DESPUÉS de una marca buena tampoco entra en bucle', async () => {
    const { mark, marker } = setup([true, false]);
    marker.update(S({}));
    await flush();
    marker.update(S({ latestId: 'm2' }));
    await flush();
    await flush();
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it('lo que llega mientras se está marcando se marca al terminar', async () => {
    let release: (v: { ok: boolean }) => void = () => undefined;
    const mark = vi
      .fn<() => Promise<{ ok: boolean }>>()
      .mockImplementationOnce(() => new Promise((r) => (release = r)))
      .mockResolvedValue({ ok: true });
    const marker = createReadMarker(() => undefined);
    marker.update(S({}), mark);
    marker.update(S({ latestId: 'm2' }), mark);
    expect(mark).toHaveBeenCalledTimes(1);
    release({ ok: true });
    await flush();
    expect(mark).toHaveBeenCalledTimes(2);
  });
});
