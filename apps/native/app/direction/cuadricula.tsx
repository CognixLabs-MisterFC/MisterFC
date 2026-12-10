import { useLocalSearchParams } from 'expo-router';
import { TeamGridScreen } from '@/screens/staff/cuadricula-equipo';

/** Asistencia o minutos de un equipo (?teamId&kind), desde la ficha del equipo. */
export default function Screen() {
  const { teamId, name, color, kind } = useLocalSearchParams<{
    teamId?: string;
    name?: string;
    color?: string;
    kind?: string;
  }>();
  return (
    <TeamGridScreen
      teamId={teamId ?? null}
      name={name ?? null}
      color={color ?? null}
      kind={kind === 'minutos' ? 'minutos' : 'asistencia'}
    />
  );
}
