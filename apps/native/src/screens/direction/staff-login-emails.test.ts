import { describe, expect, it, vi } from 'vitest';
import type { StaffLoginEmails } from '@misterfc/core';
import { leerEmailsDeEntrada } from './staff-login-emails';

describe('leerEmailsDeEntrada', () => {
  it('devuelve tal cual lo que lee, y no avisa de nada', async () => {
    const ok: StaffLoginEmails = { kind: 'ok', byMembership: new Map([['m1', 'a@b.es']]) };
    const onError = vi.fn();
    await expect(leerEmailsDeEntrada(() => Promise.resolve(ok), onError)).resolves.toBe(ok);
    expect(onError).not.toHaveBeenCalled();
  });

  it('un error ya resuelto por core se queda en error', async () => {
    const onError = vi.fn();
    await expect(
      leerEmailsDeEntrada(() => Promise.resolve({ kind: 'error' }), onError),
    ).resolves.toEqual({ kind: 'error' });
  });

  it('si la lectura LANZA, resuelve en error y lo informa (no se queda cargando)', async () => {
    const fallo = new Error('sin red');
    const onError = vi.fn();
    await expect(
      leerEmailsDeEntrada(() => Promise.reject(fallo), onError),
    ).resolves.toEqual({ kind: 'error' });
    expect(onError).toHaveBeenCalledWith(fallo);
  });
});
