import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { resolveReportRange } from '@misterfc/core';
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
  type GridPeriod,
} from '@/reports/cuadriculas-familia';
import type { GridKind } from '@/reports/cuadriculas-equipo';
import { BRAND } from '@/theme';

/**
 * Piezas de las pantallas de asistencia y minutos de la app, compartidas por la
 * familia (su hijo) y por entrenador y dirección (su equipo): el periodo (temporada o
 * mes), el detalle por fecha o por mes y los PDF.
 */

/**
 * Lo que se mira: la TEMPORADA o un MES (decisión de Jose, 10-12-2026; en el móvil no
 * hay fechas concretas). Arranca en el mes en curso (el defecto de la web) y su rango
 * no pasa de hoy. «Hoy» se fija al montar: en el render, `Date.now()` no es puro.
 * `pickMonth` abre un mes desde la temporada, como pulsar su cabecera en la web.
 */
export function useReportPeriod() {
  const [today] = useState(() => resolveReportRange({}, Date.now()).to);
  const thisMonth = monthOf(today);
  const [mode, setMode] = useState<GridPeriod['mode']>('month');
  const [month, setMonth] = useState(thisMonth);
  const period: GridPeriod =
    mode === 'season' ? { mode, today } : { mode, range: monthRange(month, today) };
  /** Clave de caché del periodo: la temporada o el mes. */
  const periodKey = mode === 'season' ? 'temporada' : month;
  function pickMonth(m: string) {
    setMonth(m);
    setMode('month');
  }
  return { mode, setMode, month, setMonth, thisMonth, period, periodKey, pickMonth };
}

/** Temporada | Mes. */
export function PeriodPicker({
  mode,
  onChange,
  accent,
}: {
  mode: GridPeriod['mode'];
  onChange: (mode: GridPeriod['mode']) => void;
  accent: string;
}) {
  const t = useTranslations('');
  const options = [
    { key: 'season', label: t('team_grids.range_season') },
    { key: 'month', label: t('team_grids.range_month') },
  ] as const;
  return (
    <View className="flex-row rounded-full border border-zinc-200 p-0.5">
      {options.map((o) => {
        const active = mode === o.key;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className="flex-1 items-center rounded-full py-2 active:opacity-60"
            style={active ? { backgroundColor: accent } : undefined}
          >
            <Text className={`text-sm font-medium ${active ? 'text-white' : 'text-[#0F1B2E]'}`}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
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

/**
 * El detalle de la temporada, agrupado por mes: el mes y lo que pone. Tocar un mes lo
 * abre por días.
 */
export function MonthRows({
  list,
  empty,
  onPick,
}: {
  list: ChildGridList;
  empty: string;
  onPick: (month: string) => void;
}) {
  const t = useTranslations('');
  const months = list.months ?? [];
  if (months.length === 0) return <Text className="text-sm text-zinc-500">{empty}</Text>;
  return (
    <>
      {months.map((m) => (
        <Pressable
          key={m.month}
          onPress={() => onPick(m.month)}
          accessibilityRole="button"
          className="flex-row items-center justify-between border-b border-zinc-100 py-2 active:opacity-60"
        >
          <Text className="flex-1 text-sm capitalize text-[#0F1B2E]">
            {`${t(`calendario.date.month.${Number(m.month.slice(5, 7)) - 1}`)} ${m.month.slice(0, 4)}`}
          </Text>
          <Text className="w-14 text-right text-base font-semibold tabular-nums text-[#0F1B2E]">
            {m.mark}
          </Text>
          <Text className="w-4 text-center text-zinc-400">›</Text>
        </Pressable>
      ))}
    </>
  );
}

/** Por mes si la lista trae meses (temporada); si no, por fecha. */
export function GridDetail({
  list,
  empty,
  onPickMonth,
}: {
  list: ChildGridList;
  empty: string;
  onPickMonth: (month: string) => void;
}) {
  return list.months ? (
    <MonthRows list={list} empty={empty} onPick={onPickMonth} />
  ) : (
    <DayRows list={list} empty={empty} />
  );
}

export function GridSection({
  title,
  empty,
  legend,
  list,
  accent,
  onPickMonth,
}: {
  title: string;
  empty: string;
  legend: string;
  list: ChildGridList;
  accent: string;
  onPickMonth: (month: string) => void;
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
      <GridDetail list={list} empty={empty} onPickMonth={onPickMonth} />
      <Text className="mt-2 text-[10px] text-zinc-400">{legend}</Text>
    </View>
  );
}

/**
 * Los PDF del equipo (`kinds`), con el mismo periodo que la pantalla. Como en «Mi informe»:
 * en el móvil «descargar» es COMPARTIR (hoja del sistema). Sin red no se llama.
 */
export function PdfButtons({
  teamId,
  period,
  kinds,
}: {
  teamId: string;
  period: GridPeriod;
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
        gridPdfPath(appLocale(), teamId, kind, period),
        period.mode === 'season'
          ? `${kind}-temporada.pdf`
          : `${kind}-${period.range.from}-${period.range.to}.pdf`,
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
