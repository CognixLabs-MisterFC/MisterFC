import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { resolveReportRange, type ReportRange } from '@misterfc/core';
import { useIsOnline } from '@/data/connectivity';
import { downloadServerFile } from '@/lib/server-api';
import { formatShortDate } from '@/lib/format-date';
import { appLocale, useTranslations } from '@/locale/provider';
import {
  gridPdfPath,
  monthOf,
  monthRange,
  shiftMonth,
  type ChildGridList,
} from '@/reports/cuadriculas-familia';
import type { GridKind } from '@/reports/cuadriculas-equipo';
import { BRAND } from '@/theme';

/**
 * Piezas de las pantallas de asistencia y minutos de la app, compartidas por la
 * familia (su hijo) y por entrenador y dirección (su equipo): el mes, el detalle por
 * fecha y los PDF.
 */

/**
 * El mes que se mira: arranca en el mes en curso (el defecto de la web) y su rango no
 * pasa de hoy. «Hoy» se fija al montar: en el render, `Date.now()` no es puro.
 */
export function useReportMonth() {
  const [today] = useState(() => resolveReportRange({}, Date.now()).to);
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState(thisMonth);
  return { month, setMonth, thisMonth, range: monthRange(month, today) };
}

/** Hacia atrás sin límite; hacia delante, hasta el mes en curso. */
export function MonthPicker({
  month,
  thisMonth,
  onChange,
}: {
  month: string;
  thisMonth: string;
  onChange: (month: string) => void;
}) {
  const t = useTranslations('');
  const label = `${t(`calendario.date.month.${Number(month.slice(5, 7)) - 1}`)} ${month.slice(0, 4)}`;
  return (
    <View className="flex-row items-center justify-between">
      <MonthArrow
        label="‹"
        a11y={t('family_grids.prev_month')}
        onPress={() => onChange(shiftMonth(month, -1))}
      />
      <Text className="text-base font-semibold capitalize text-[#0F1B2E]">{label}</Text>
      <MonthArrow
        label="›"
        a11y={t('family_grids.next_month')}
        disabled={month >= thisMonth}
        onPress={() => onChange(shiftMonth(month, 1))}
      />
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

/** El detalle por fecha de una lista: fecha, evento y marca. */
export function DayRows({ list, empty }: { list: ChildGridList; empty: string }) {
  const t = useTranslations('');
  if (list.entries.length === 0) return <Text className="text-sm text-zinc-500">{empty}</Text>;
  return (
    <>
      {list.entries.map((e) => (
        <View
          key={e.column.eventId}
          className="flex-row items-center justify-between border-b border-zinc-100 py-2"
        >
          <View className="flex-1 pr-2">
            <Text className="text-sm text-[#0F1B2E]">{formatShortDate(t, e.column.startsAt)}</Text>
            <Text className="text-xs text-zinc-400" numberOfLines={1}>
              {e.column.opponentName ?? e.column.title}
            </Text>
          </View>
          <Text className="w-10 text-right text-base font-semibold tabular-nums text-[#0F1B2E]">
            {e.mark}
          </Text>
        </View>
      ))}
    </>
  );
}

export function GridSection({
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
      <DayRows list={list} empty={empty} />
      <Text className="mt-2 text-[10px] text-zinc-400">{legend}</Text>
    </View>
  );
}

/**
 * Los PDF del equipo (`kinds`), con el mismo mes que la pantalla. Como en «Mi informe»:
 * en el móvil «descargar» es COMPARTIR (hoja del sistema). Sin red no se llama.
 */
export function PdfButtons({
  teamId,
  range,
  kinds,
}: {
  teamId: string;
  range: ReportRange;
  kinds: readonly GridKind[];
}) {
  const t = useTranslations('');
  const online = useIsOnline();
  const [busy, setBusy] = useState<GridKind | null>(null);
  const [state, setState] = useState<'idle' | 'error' | 'unavailable'>('idle');

  async function download(kind: GridKind) {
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
        {kinds.map((kind) => (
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
