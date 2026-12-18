import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useIsOnline } from '@/data/connectivity';
import { invalidateAfterWrite } from '@/data/cache-resources';
import { createReadMarker } from './read-marker';

const NOOP = () => Promise.resolve({ ok: false });

/**
 * Marca leído un hilo mientras está DELANTE: al enfocarlo (también al volver a una
 * pantalla que no se desmontó) y con cada mensaje nuevo que trae el polling. La
 * regla vive en `read-marker` (punto 9, 18-12-2026). `mark` null = aún no se puede
 * (sin hilo o sin usuario).
 */
export function useMarkReadWhileOpen(
  mark: (() => Promise<{ ok: boolean }>) | null,
  latestId: string | null,
): void {
  const online = useIsOnline();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // El marcador vive lo que la pantalla; la escritura cambia con el hilo y se le pasa
  // en cada `update`.
  const [marker] = useState(() =>
    createReadMarker(() => void invalidateAfterWrite('markConversationRead')),
  );

  useEffect(() => {
    // Sin hilo o sin usuario cuenta como fuera de la pantalla: nada que marcar.
    marker.update({ focused: focused && mark != null, online, latestId }, mark ?? NOOP);
  }, [marker, mark, focused, online, latestId]);
}
