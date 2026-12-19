import { View } from 'react-native';
import { CalendarioScreen } from '@/screens/family/calendario';
import { directionEventTarget } from '@/notifications/feed-target';
import { NewEventButton } from '@/calendario/new-event-button';
import { useApp } from '@/auth/context';
import { BRAND } from '@/theme';

/**
 * 18-F3c — Sub-destino "Próximos eventos" del calendario de dirección: la agenda en modo
 * CLUB-WIDE (todos los eventos del club, sin scope por-usuario). Read-only; el tap enruta
 * con `directionEventTarget`. Alcanzado desde la tarjeta del lanzador.
 *
 * Punto 1 — botón «Nuevo evento» (un evento suelto de cualquier equipo del club).
 */
export default function Screen() {
  const { theme } = useApp();
  return (
    <View className="flex-1 bg-white">
      <View className="flex-row justify-end px-4 pt-3">
        <NewEventButton href="/direction/evento-nuevo" accent={theme?.color ?? BRAND.navy} />
      </View>
      <CalendarioScreen clubWide eventTarget={directionEventTarget} />
    </View>
  );
}
