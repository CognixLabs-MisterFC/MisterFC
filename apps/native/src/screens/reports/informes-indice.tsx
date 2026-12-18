import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  clubScopedCacheKey,
  listReportTeamsFromClient,
  type Role,
  type TeamGridHeader,
} from '@misterfc/core';
import { useApp } from '@/auth/context';
import { useSession } from '@/auth/session';
import { useCached } from '@/data/use-cached';
import { OfflineBanner, EmptyState, LoadingScreen, ScreenTitle } from '@/ui/feedback';
import { useTranslations } from '@/locale/provider';
import { BRAND } from '@/theme';
import { ListCard } from '@/screens/staff/hub-parts';
import type { GridKind } from '@/reports/cuadriculas-equipo';
import { reportsIndexEntries, teamGridHref, type ReportsArea } from '@/reports/informes-indice';

/**
 * Equipos con informe que ve el usuario: core con el rol REAL del club (el entrenador y
 * el coordinador, los suyos; la dirección, todos los de la temporada activa). Las dos
 * pantallas comparten la caché: es el mismo dato.
 */
function useReportTeams() {
  const { activeClub } = useApp();
  const { user } = useSession();
  const clubId = activeClub?.club.id ?? null;
  const role = (activeClub?.role ?? null) as Role | null;
  const userId = user?.id ?? null;
  return useCached<TeamGridHeader[]>(
    clubScopedCacheKey('informes-equipos', clubId ?? 'none'),
    (sb) =>
      clubId && role && userId
        ? listReportTeamsFromClient(sb, { clubId, role, userId })
        : Promise.resolve([]),
  );
}

/**
 * Índice «Informes» de la app (punto 11, 18-12-2026), como el `/informes` de la web:
 * primero el informe (asistencia, minutos) y dentro el equipo; abajo, los de desarrollo.
 * Área-neutral: lo montan `/staff/informes` y `/direction/informes`.
 */
export function ReportsIndexScreen({ area }: { area: ReportsArea }) {
  const t = useTranslations('');
  const { theme } = useApp();
  const router = useRouter();
  const accent = theme?.color ?? BRAND.navy;
  const { data, fromCache, loading } = useReportTeams();

  if (loading) return <LoadingScreen />;
  const entries = reportsIndexEntries(area, data?.length ?? 0);

  const title = (key: (typeof entries)[number]['key']) =>
    key === 'asistencia'
      ? t('team_grids.attendance.title')
      : key === 'minutos'
        ? t('team_grids.minutes.title')
        : t('informes.title');

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <ScreenTitle>{t('reports_index.title')}</ScreenTitle>
        <Text className="text-sm font-semibold text-zinc-500">{t('reports_index.by_team')}</Text>
        {(data?.length ?? 0) === 0 && (
          <Text className="text-sm text-zinc-400">{t('reports_index.no_teams')}</Text>
        )}
        {entries.map((entry) => (
          <View key={entry.key} style={{ gap: 10 }}>
            {entry.key === 'desarrollo' && (
              <Text className="mt-2 text-sm font-semibold text-zinc-500">
                {t('reports_index.other')}
              </Text>
            )}
            <ListCard accent={accent} onPress={() => router.push(entry.href)}>
              <Text className="text-base font-bold text-[#0F1B2E]">{title(entry.key)}</Text>
            </ListCard>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * Índice «Informes» → todos los equipos que ve el usuario para un informe (asistencia o
 * minutos); tocar uno abre su cuadrícula (la misma pantalla que desde la ficha del
 * equipo).
 */
export function ReportTeamsScreen({ area, kind }: { area: ReportsArea; kind: GridKind }) {
  const t = useTranslations('');
  const { theme } = useApp();
  const router = useRouter();
  const accent = theme?.color ?? BRAND.navy;
  const { data, fromCache, loading } = useReportTeams();

  if (loading) return <LoadingScreen />;
  const teams = data ?? [];
  if (teams.length === 0) {
    return (
      <View className="flex-1 bg-white">
        <OfflineBanner show={fromCache} />
        <EmptyState message={t('reports_index.no_teams')} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <ScreenTitle>
          {kind === 'minutos' ? t('team_grids.minutes.title') : t('team_grids.attendance.title')}
        </ScreenTitle>
        <Text className="text-sm text-zinc-500">{t('mis_equipos.pick_team')}</Text>
        {teams.map((team) => (
          <ListCard
            key={team.id}
            accent={accent}
            onPress={() => router.push(teamGridHref(area, team, kind))}
          >
            <Text className="text-base font-bold text-[#0F1B2E]" numberOfLines={1}>
              {team.name}
            </Text>
          </ListCard>
        ))}
      </ScrollView>
    </View>
  );
}
