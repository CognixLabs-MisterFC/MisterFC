import { Pressable, Text } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useTranslations } from '@/locale/provider';

/**
 * Punto 1 — botón «Nuevo evento» de los calendarios de cuerpo técnico y dirección.
 * El MISMO en los dos (decisión de Jose, 19-12: «el director también crea eventos»);
 * cada área lo apunta a su ruta `evento-nuevo`.
 */
export function NewEventButton({ href, accent }: { href: Href; accent: string }) {
  const t = useTranslations('');
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(href)}
      className="rounded-full px-3 py-1"
      style={{ backgroundColor: accent }}
    >
      <Text className="text-xs font-semibold text-white">+ {t('calendario.new.trigger')}</Text>
    </Pressable>
  );
}
