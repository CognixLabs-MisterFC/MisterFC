import type { StaffLoginEmails } from '@misterfc/core';

/**
 * EMAIL DE ENTRADA del cuerpo técnico en la app de dirección (decisión de Jose,
 * 10-12-2026: listado y ficha, como en la web). Lógica pura, sin React ni
 * react-native, para poder probarla en Node; el hook está en
 * `use-staff-login-emails.ts`.
 *
 * `getStaffLoginEmailsFromClient` (core) ya convierte un error de la RPC en
 * `{ kind: 'error' }`. Esto cubre el otro camino: que la lectura LANCE (sin red, un
 * fallo del cliente). Sin el `catch` la promesa rechazaría, el hook no saldría nunca
 * de «cargando» y la pantalla no diría nada: ni el email ni el aviso.
 */
export async function leerEmailsDeEntrada(
  leer: () => Promise<StaffLoginEmails>,
  onError: (err: unknown) => void,
): Promise<StaffLoginEmails> {
  try {
    return await leer();
  } catch (err) {
    onError(err);
    return { kind: 'error' };
  }
}
