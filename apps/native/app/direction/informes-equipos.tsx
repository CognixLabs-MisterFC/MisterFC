import { useLocalSearchParams } from 'expo-router';
import { ReportTeamsScreen } from '@/screens/reports/informes-indice';

/** Índice de Informes → equipos con asistencia o minutos (?kind). href:null. */
export default function Screen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return (
    <ReportTeamsScreen area="direction" kind={kind === 'minutos' ? 'minutos' : 'asistencia'} />
  );
}
