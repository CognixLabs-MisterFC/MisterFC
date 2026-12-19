import { Text, View } from 'react-native';
import { useTranslations } from '@/locale/provider';
import type { PlayerStatsRow } from './player-stats';

/**
 * Punto 7 — «En directo, ver los minutos y estadísticas de cada jugador».
 *
 * Tabla de una fila por jugador: minutos y goles, asistencias y tarjetas. Las
 * filas llegan ya calculadas (`buildPlayerStatsRows`, con el motor de core); aquí
 * solo se pintan. Los textos son los de la tabla de la web (`partido_directo.stats_*`),
 * del catálogo compartido.
 *
 * `rows === null` es «no se pudo leer», y se DICE: una tabla vacía o con todos a 0
 * sería un minutaje falso con cara de bueno.
 */
export function PlayerStatsCard({ rows }: { rows: PlayerStatsRow[] | null }) {
  const t = useTranslations('');
  const num = (n: number) => (n > 0 ? String(n) : '·');
  return (
    <View className="rounded-2xl border border-zinc-200 p-4">
      <Text className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-400">
        {t('partido_directo.stats_title')}
      </Text>
      {rows === null ? (
        <Text className="py-4 text-center text-sm text-zinc-400">
          {t('directo_control.stats_unavailable')}
        </Text>
      ) : rows.length === 0 ? (
        <Text className="py-4 text-center text-sm text-zinc-400">
          {t('partido_directo.stats_empty')}
        </Text>
      ) : (
        <>
          <View className="flex-row items-center border-b border-zinc-200 pb-1">
            <Text className="flex-1 text-[10px] font-semibold uppercase text-zinc-400">
              {t('partido_directo.stats_col_player')}
            </Text>
            {(['minutes', 'goals', 'assists', 'yellows', 'reds'] as const).map((c) => (
              <Text
                key={c}
                className="w-11 text-right text-[10px] font-semibold uppercase text-zinc-400"
                numberOfLines={1}
              >
                {t(`partido_directo.stats_col_${c}`)}
              </Text>
            ))}
          </View>
          {rows.map((r) => (
            <View
              key={r.playerId}
              className="flex-row items-center border-b border-zinc-100 py-1.5"
              style={{ opacity: r.absent ? 0.5 : 1 }}
            >
              <View className="flex-1 flex-row items-center gap-1.5">
                <Text className="w-6 text-right text-xs text-zinc-400 tabular-nums">
                  {r.dorsal ?? ''}
                </Text>
                <Text className="shrink text-sm text-[#0F1B2E]" numberOfLines={1}>
                  {r.label}
                </Text>
                {r.absent ? (
                  <Text className="rounded bg-amber-100 px-1 text-[10px] uppercase text-amber-700">
                    {t('partido_directo.bench_status.absent')}
                  </Text>
                ) : r.expelled ? (
                  <Text className="rounded bg-red-100 px-1 text-[10px] uppercase text-red-600">
                    {t('partido_directo.bench_status.expelled')}
                  </Text>
                ) : null}
              </View>
              <Text className="w-11 text-right text-sm font-medium text-[#0F1B2E] tabular-nums">
                {t('partido_directo.stats_minutes', { n: String(r.playedMinutes) })}
              </Text>
              <Text className="w-11 text-right text-sm tabular-nums">{num(r.goals)}</Text>
              <Text className="w-11 text-right text-sm tabular-nums">{num(r.assists)}</Text>
              <Text className="w-11 text-right text-sm tabular-nums">{num(r.yellowCards)}</Text>
              <Text className="w-11 text-right text-sm tabular-nums">{num(r.redCards)}</Text>
            </View>
          ))}
          <Text className="mt-2 text-[11px] leading-tight text-zinc-400">
            {t('partido_directo.stats_hint')}
          </Text>
        </>
      )}
    </View>
  );
}
