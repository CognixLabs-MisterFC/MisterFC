import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { teamScopedCacheKey, type Role } from '@misterfc/core';
import { useApp } from '@/auth/context';
import { useSession } from '@/auth/session';
import { useCached } from '@/data/use-cached';
import { OfflineBanner, LoadingScreen, EmptyState, ScreenTitle } from '@/ui/feedback';
import { useTranslations } from '@/locale/provider';
import { loadTeamGridView, type GridKind, type TeamGridView } from '@/reports/cuadriculas-equipo';
import {
  GridDetail,
  MonthPicker,
  PdfButtons,
  PeriodPicker,
  useReportPeriod,
} from '@/screens/reports/grid-parts';
import { BRAND } from '@/theme';

/**
 * Asistencia o minutos de UN equipo, para entrenador y dirección (área-neutral: la
 * montan `/staff/cuadricula` y `/direction/cuadricula` desde la ficha del equipo).
 *
 * En el móvil no hay tabla ancha: lista de jugadores con su total y, al tocar uno, su
 * detalle por fecha (decisión de Jose, 10-12-2026). La temporada entera o un mes,
 * como la familia; en la temporada el detalle va por mes y tocar un mes lo abre por
 * días. El PDF, del mismo periodo (las rutas de la web aceptan el token de la app).
 *
 * Quién ve qué, core con el rol REAL del club: el entrenador, sus equipos; la
 * dirección, todos. Caché team-scoped por tipo y periodo.
 */
export function TeamGridScreen({
  teamId,
  name,
  color,
  kind,
}: {
  teamId: string | null;
  name: string | null;
  color: string | null;
  kind: GridKind;
}) {
  const t = useTranslations('');
  const { activeClub, theme } = useApp();
  const { user } = useSession();
  const clubId = activeClub?.club.id ?? null;
  const role = (activeClub?.role ?? null) as Role | null;
  const userId = user?.id ?? null;
  const accent = color || theme?.color || BRAND.navy;
  const { mode, setMode, month, setMonth, thisMonth, period, periodKey, pickMonth } =
    useReportPeriod();
  const [open, setOpen] = useState<string | null>(null);

  const { data, fromCache, loading } = useCached<TeamGridView | null>(
    `${teamScopedCacheKey(`grid-${kind}`, clubId ?? 'none', teamId ?? 'none')}.${periodKey}`,
    (sb) =>
      clubId && role && userId && teamId
        ? loadTeamGridView(sb, { clubId, role, userId, teamId, kind, period })
        : Promise.resolve(null),
  );

  if (!teamId) return <EmptyState message={t('equipo_detalle.pick_team')} />;

  const keys =
    kind === 'asistencia'
      ? {
          title: 'team_grids.attendance.title',
          empty: 'team_grids.attendance.empty',
          legend:
            mode === 'season'
              ? 'team_grids.attendance.legend_season'
              : 'team_grids.attendance.legend',
        }
      : {
          title: 'team_grids.minutes.title',
          empty: 'team_grids.minutes.empty',
          legend:
            mode === 'season' ? 'team_grids.minutes.legend_season' : 'team_grids.minutes.legend',
        };

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
        <ScreenTitle>{name ?? t('equipo_detalle.title')}</ScreenTitle>
        <Text className="-mt-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
          {t(keys.title)}
        </Text>

        <PeriodPicker mode={mode} onChange={setMode} accent={accent} />
        {mode === 'month' ? (
          <MonthPicker month={month} thisMonth={thisMonth} onChange={setMonth} />
        ) : null}

        {loading ? (
          <LoadingScreen />
        ) : !data || data.players.length === 0 ? (
          <EmptyState message={t('team_grids.no_players')} />
        ) : data.noEvents ? (
          <EmptyState message={t(keys.empty)} />
        ) : (
          <View className="rounded-2xl border border-zinc-200">
            {data.players.map((p, i) => {
              const isOpen = open === p.playerId;
              return (
                <View key={p.playerId} className={i > 0 ? 'border-t border-zinc-100' : ''}>
                  <Pressable
                    onPress={() => setOpen(isOpen ? null : p.playerId)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    className="flex-row items-center gap-3 px-4 py-3 active:opacity-60"
                  >
                    <Text className="flex-1 text-sm text-[#0F1B2E]" numberOfLines={1}>
                      {p.label}
                    </Text>
                    <Text className="text-sm font-bold tabular-nums" style={{ color: accent }}>
                      {p.list.total}
                    </Text>
                    <Text className="w-4 text-center text-zinc-400">{isOpen ? '▾' : '▸'}</Text>
                  </Pressable>
                  {isOpen ? (
                    <View className="px-4 pb-2">
                      <GridDetail list={p.list} empty={t(keys.empty)} onPickMonth={pickMonth} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}

        <Text className="text-[10px] text-zinc-400">{t(keys.legend)}</Text>
        <PdfButtons teamId={teamId} period={period} kinds={[kind]} />
      </ScrollView>
    </View>
  );
}
