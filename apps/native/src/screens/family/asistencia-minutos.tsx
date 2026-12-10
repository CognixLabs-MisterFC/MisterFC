import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { playerScopedCacheKey, resolveReportRange, type ReportRange } from '@misterfc/core';
import { useApp } from '@/auth/context';
import { useSession } from '@/auth/session';
import { useActivePlayer } from '@/auth/active-player';
import { useCached } from '@/data/use-cached';
import { useIsOnline } from '@/data/connectivity';
import { downloadServerFile } from '@/lib/server-api';
import { formatShortDate } from '@/lib/format-date';
import { OfflineBanner, LoadingScreen, EmptyState } from '@/ui/feedback';
import { ChildSelector } from '@/ui/child-selector';
import { appLocale, useTranslations } from '@/locale/provider';
import {
  gridPdfPath,
  loadChildTeamReports,
  monthOf,
  monthRange,
  shiftMonth,
  type ChildGridList,
  type ChildTeamReport,
} from '@/reports/cuadriculas-familia';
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

  // «Hoy» en Madrid: el mismo que usa el rango por defecto de la web. Se fija al
  // montar (en el render, `Date.now()` no es puro).
  const [today] = useState(() => resolveReportRange({}, Date.now()).to);
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState(thisMonth);
  const range = monthRange(month, today);

  const { data, fromCache, loading } = useCached<ChildTeamReport[] | null>(
    `${playerScopedCacheKey('asistencia-minutos', clubId ?? 'none', playerId ?? 'none')}.${month}`,
    (sb) =>
      clubId && userId && playerId
        ? loadChildTeamReports(sb, { clubId, userId, playerId, range })
        : Promise.resolve(null),
  );

  if (!playerId) return <EmptyState message={t('child.none')} />;

  const monthLabel = `${t(`calendario.date.month.${Number(month.slice(5, 7)) - 1}`)} ${month.slice(0, 4)}`;

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <ChildSelector readOnly />

        {/* El mes: hacia atrás sin límite; hacia delante, hasta el mes en curso. */}
        <View className="flex-row items-center justify-between">
          <MonthArrow
            label="‹"
            a11y={t('family_grids.prev_month')}
            onPress={() => setMonth(shiftMonth(month, -1))}
          />
          <Text className="text-base font-semibold capitalize text-[#0F1B2E]">{monthLabel}</Text>
          <MonthArrow
            label="›"
            a11y={t('family_grids.next_month')}
            disabled={month >= thisMonth}
            onPress={() => setMonth(shiftMonth(month, 1))}
          />
        </View>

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
              <PdfButtons teamId={r.team.id} range={range} />
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function MonthArrow({
  label,
  a11y,
  disabled = false,
  onPress,
}: {
  label: string;
  a11y: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      className="h-10 w-10 items-center justify-center rounded-full border border-zinc-200 active:opacity-60"
      style={disabled ? { opacity: 0.3 } : undefined}
    >
      <Text className="text-xl text-[#0F1B2E]">{label}</Text>
    </Pressable>
  );
}

function GridSection({
  title,
  empty,
  legend,
  list,
  accent,
}: {
  title: string;
  empty: string;
  legend: string;
  list: ChildGridList;
  accent: string;
}) {
  const t = useTranslations('');
  return (
    <View className="rounded-2xl border border-zinc-200 p-4">
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{title}</Text>
        <Text className="text-sm font-bold tabular-nums" style={{ color: accent }}>
          {t('team_grids.col_total')}: {list.total}
        </Text>
      </View>
      {list.entries.length === 0 ? (
        <Text className="text-sm text-zinc-500">{empty}</Text>
      ) : (
        list.entries.map((e) => (
          <View
            key={e.column.eventId}
            className="flex-row items-center justify-between border-b border-zinc-100 py-2"
          >
            <View className="flex-1 pr-2">
              <Text className="text-sm text-[#0F1B2E]">
                {formatShortDate(t, e.column.startsAt)}
              </Text>
              <Text className="text-xs text-zinc-400" numberOfLines={1}>
                {e.column.opponentName ?? e.column.title}
              </Text>
            </View>
            <Text className="w-10 text-right text-base font-semibold tabular-nums text-[#0F1B2E]">
              {e.mark}
            </Text>
          </View>
        ))
      )}
      <Text className="mt-2 text-[10px] text-zinc-400">{legend}</Text>
    </View>
  );
}

/**
 * Los dos PDF del equipo, con el mismo mes que la pantalla. Como en «Mi informe»:
 * en el móvil «descargar» es COMPARTIR (hoja del sistema). Sin red no se llama.
 */
function PdfButtons({ teamId, range }: { teamId: string; range: ReportRange }) {
  const t = useTranslations('');
  const online = useIsOnline();
  const [busy, setBusy] = useState<'asistencia' | 'minutos' | null>(null);
  const [state, setState] = useState<'idle' | 'error' | 'unavailable'>('idle');

  async function download(kind: 'asistencia' | 'minutos') {
    if (!online || busy) return;
    setBusy(kind);
    setState('idle');
    try {
      const uri = await downloadServerFile(
        gridPdfPath(appLocale(), teamId, kind, range),
        `${kind}-${range.from}-${range.to}.pdf`,
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: t(
            kind === 'asistencia' ? 'family_grids.pdf_attendance' : 'family_grids.pdf_minutes',
          ),
        });
      }
    } catch (e) {
      setState((e as Error)?.message === 'no_web_url' ? 'unavailable' : 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <View>
      <View className="flex-row flex-wrap gap-2">
        {(['asistencia', 'minutos'] as const).map((kind) => (
          <Pressable
            key={kind}
            onPress={() => download(kind)}
            disabled={!online || busy !== null}
            accessibilityRole="button"
            className="flex-row items-center gap-2 rounded-full border border-zinc-300 px-4 py-2 active:opacity-60"
            style={!online || busy !== null ? { opacity: 0.5 } : undefined}
          >
            {busy === kind ? <ActivityIndicator size="small" color={BRAND.navy} /> : null}
            <Text className="text-sm font-medium text-[#0F1B2E]">
              {t(
                kind === 'asistencia' ? 'family_grids.pdf_attendance' : 'family_grids.pdf_minutes',
              )}
            </Text>
          </Pressable>
        ))}
      </View>
      {!online ? (
        <Text className="mt-2 text-xs text-amber-600">{t('informe.download_offline')}</Text>
      ) : null}
      {state === 'error' ? (
        <Text className="mt-2 text-xs text-red-600">{t('informe.download_error')}</Text>
      ) : null}
      {state === 'unavailable' ? (
        <Text className="mt-2 text-xs text-red-600">{t('informe.download_unavailable')}</Text>
      ) : null}
    </View>
  );
}
