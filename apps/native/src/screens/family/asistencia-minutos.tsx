import { ScrollView, Text, View } from 'react-native';
import { playerScopedCacheKey } from '@misterfc/core';
import { useApp } from '@/auth/context';
import { useSession } from '@/auth/session';
import { useActivePlayer } from '@/auth/active-player';
import { useCached } from '@/data/use-cached';
import { OfflineBanner, LoadingScreen, EmptyState } from '@/ui/feedback';
import { ChildSelector } from '@/ui/child-selector';
import { useTranslations } from '@/locale/provider';
import { loadChildTeamReports, type ChildTeamReport } from '@/reports/cuadriculas-familia';
import { GridSection, MonthPicker, PdfButtons, useReportMonth } from '@/screens/reports/grid-parts';
import { BRAND } from '@/theme';

/**
 * Asistencia y minutos del HIJO ACTIVO, mes a mes: la vista de familia del bloque de
 * informes, que en la web no ve nadie con el corte de familias encendido. Datos y
 * permisos, de core: los MISMOS `getTeam*GridFromClient` que la web.
 *
 * La carga (`loadChildTeamReports`) va con rol `jugador` fijo: ver allí por qué.
 *
 * Caché PLAYER-SCOPED por mes. El PDF lo genera la web (las mismas rutas que en el
 * navegador) con el token de la app, como el de «Mi informe».
 */
export function AsistenciaMinutosScreen() {
  const t = useTranslations('');
  const { activeClub, theme } = useApp();
  const { user } = useSession();
  const { activePlayer } = useActivePlayer();
  const clubId = activeClub?.club.id ?? null;
  const userId = user?.id ?? null;
  const playerId = activePlayer?.id ?? null;
  const accent = theme?.color ?? BRAND.navy;

  const { month, setMonth, thisMonth, range } = useReportMonth();

  const { data, fromCache, loading } = useCached<ChildTeamReport[] | null>(
    `${playerScopedCacheKey('asistencia-minutos', clubId ?? 'none', playerId ?? 'none')}.${month}`,
    (sb) =>
      clubId && userId && playerId
        ? loadChildTeamReports(sb, { clubId, userId, playerId, range })
        : Promise.resolve(null),
  );

  if (!playerId) return <EmptyState message={t('child.none')} />;

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <ChildSelector readOnly />

        <MonthPicker month={month} thisMonth={thisMonth} onChange={setMonth} />

        {loading ? (
          <LoadingScreen />
        ) : !data || data.length === 0 ? (
          <EmptyState message={t('family_grids.none')} />
        ) : (
          data.map((r) => (
            <View key={r.team.id} className="gap-3">
              <Text className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                {r.team.name} · {r.team.season}
              </Text>
              {r.attendance ? (
                <GridSection
                  title={t('team_grids.attendance.title')}
                  empty={t('team_grids.attendance.empty')}
                  legend={t('team_grids.attendance.legend')}
                  list={r.attendance}
                  accent={accent}
                />
              ) : null}
              {r.minutes ? (
                <GridSection
                  title={t('team_grids.minutes.title')}
                  empty={t('team_grids.minutes.empty')}
                  legend={t('team_grids.minutes.legend')}
                  list={r.minutes}
                  accent={accent}
                />
              ) : null}
              <PdfButtons teamId={r.team.id} range={range} kinds={['asistencia', 'minutos']} />
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
