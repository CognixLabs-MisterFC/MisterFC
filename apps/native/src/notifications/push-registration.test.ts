import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@misterfc/core';

/**
 * Punto 8 de la ronda de pruebas (18-12-2026): en iOS la tarjeta del perfil daba
 * error con el permiso concedido y no llegaba nada. El registro se cortaba si el
 * aparato no era Android, antes incluso de mirar el permiso. La Push Key de APNs ya
 * está en EAS: el registro va igual en las dos plataformas y guarda la REAL.
 *
 * `react-native` y los módulos de Expo son nativos: se sustituyen por espías para
 * cargar el módulo en Node (mismo patrón que `purchases.test`).
 */
const { platform, perm, rpcCalls, deleteFilters } = vi.hoisted(() => ({
  platform: { os: 'ios' as 'ios' | 'android' },
  perm: { granted: true },
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  deleteFilters: [] as [string, unknown][],
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return platform.os;
    },
  },
}));
vi.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationChannelAsync: vi.fn(async () => null),
  getPermissionsAsync: vi.fn(async () => ({ granted: perm.granted, canAskAgain: true })),
  requestPermissionsAsync: vi.fn(async () => ({ granted: perm.granted, canAskAgain: true })),
  getExpoPushTokenAsync: vi.fn(async () => ({ data: 'ExponentPushToken[abc]' })),
}));
vi.mock('expo-device', () => ({
  manufacturer: 'Apple',
  modelName: 'iPhone 15',
  osVersion: '18.2',
}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { eas: { projectId: 'p' } } } },
}));
vi.mock('@sentry/react-native', () => ({
  withScope: vi.fn(),
  captureException: vi.fn(),
}));
vi.mock('./opt-out-store', () => ({
  isPushOptedOut: vi.fn(async () => false),
  setPushOptedOut: vi.fn(async () => undefined),
}));

import * as Notifications from 'expo-notifications';
import {
  disablePushOnThisDevice,
  enablePushNotifications,
  registerPushTokenIfPermitted,
} from './push-registration';

function fakeSupabase() {
  return {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      return { error: null };
    },
    from: () => ({
      delete: () => ({
        eq: async (col: string, val: unknown) => {
          deleteFilters.push([col, val]);
          return { error: null };
        },
      }),
    }),
  } as unknown as SupabaseClient<Database>;
}

beforeEach(() => {
  platform.os = 'ios';
  perm.granted = true;
  rpcCalls.length = 0;
  deleteFilters.length = 0;
  vi.mocked(Notifications.getExpoPushTokenAsync).mockResolvedValue({
    data: 'ExponentPushToken[abc]',
  } as Awaited<ReturnType<typeof Notifications.getExpoPushTokenAsync>>);
});

describe('registro del token de push en iOS', () => {
  it('con el permiso concedido, registra el token como ios', async () => {
    const res = await registerPushTokenIfPermitted(fakeSupabase(), 'u1');
    expect(res).toEqual({ ok: true, token: 'ExponentPushToken[abc]' });
    expect(rpcCalls).toEqual([
      {
        fn: 'register_expo_push_token',
        args: {
          p_token: 'ExponentPushToken[abc]',
          p_platform: 'ios',
          p_device_info: 'Apple · iPhone 15 · iOS 18.2',
        },
      },
    ]);
  });

  it('la tarjeta del perfil queda activada, no en error', async () => {
    expect(await enablePushNotifications(fakeSupabase(), 'u1')).toEqual({ status: 'enabled' });
  });

  it('sin permiso no registra nada (lo que corta es el permiso, no la plataforma)', async () => {
    perm.granted = false;
    expect(await registerPushTokenIfPermitted(fakeSupabase(), 'u1')).toEqual({
      ok: false,
      reason: 'no-permission',
    });
    expect(rpcCalls).toEqual([]);
  });

  it('en Android sigue registrando como android', async () => {
    platform.os = 'android';
    await registerPushTokenIfPermitted(fakeSupabase(), 'u1');
    expect(rpcCalls[0]?.args.p_platform).toBe('android');
  });

  it('apagar sin token legible borra solo los de la plataforma de ESTE aparato', async () => {
    vi.mocked(Notifications.getExpoPushTokenAsync).mockRejectedValue(new Error('sin token'));
    expect(await disablePushOnThisDevice(fakeSupabase(), 'u1')).toEqual({ ok: true });
    expect(deleteFilters).toEqual([['platform', 'ios']]);
  });
});
