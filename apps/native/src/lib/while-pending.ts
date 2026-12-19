/**
 * Punto 10 de la ronda de pruebas — feedback inmediato en las acciones lentas.
 *
 * El «ocupado» de un botón se enciende al pulsar y se apaga cuando la pantalla YA
 * enseña el resultado: después de la escritura Y de la relectura (`await refresh()`
 * dentro de `task`). Antes se apagaba al volver la escritura, con la relectura aún en
 * vuelo, y durante 1-2 s el botón volvía a estar activo con el estado viejo: parecía
 * que no se había pulsado.
 *
 * El `finally` lo apaga también si `task` lanza: nunca un botón ocupado para siempre.
 */
export async function whilePending<T>(
  setPending: (pending: boolean) => void,
  task: () => Promise<T>,
): Promise<T> {
  setPending(true);
  try {
    return await task();
  } finally {
    setPending(false);
  }
}
