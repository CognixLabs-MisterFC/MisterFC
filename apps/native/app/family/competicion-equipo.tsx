import { useLocalSearchParams } from 'expo-router';
import { CompeticionEquipoScreen } from '@/screens/competicion/competicion';

/** Competición de un equipo (?teamId), desde el índice. href:null. */
export default function Screen() {
  const { teamId } = useLocalSearchParams<{ teamId?: string }>();
  return <CompeticionEquipoScreen teamId={teamId ?? null} />;
}
