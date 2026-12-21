import { useLocalSearchParams } from 'expo-router';
import { CompeticionEquipoScreen } from '@/screens/competicion/competicion';

/** Competición de un equipo (?teamId), desde el índice o el aviso de sanción (?tab). href:null. */
export default function Screen() {
  const { teamId, tab } = useLocalSearchParams<{ teamId?: string; tab?: string }>();
  return <CompeticionEquipoScreen teamId={teamId ?? null} tab={tab ?? null} />;
}
