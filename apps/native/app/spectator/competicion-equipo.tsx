import { useLocalSearchParams } from 'expo-router';
import { CompeticionEquipoSeguidorScreen } from '@/screens/competicion/competicion';

/** Competición de un equipo (?teamId), para el seguidor. href:null. */
export default function Screen() {
  const { teamId } = useLocalSearchParams<{ teamId?: string }>();
  return <CompeticionEquipoSeguidorScreen teamId={teamId ?? null} />;
}
