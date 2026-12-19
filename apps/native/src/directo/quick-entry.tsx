import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  PENALTY_OUTCOMES,
  type LineupRosterPlayer,
  type PenaltyOutcome,
  type QuickEntryInput,
} from '@misterfc/core';
import { useTranslations } from '@/locale/provider';

/**
 * O2-9b — ENTRADA RÁPIDA de eventos del directo (staff), en DOS COLUMNAS.
 *
 * Punto 6 de la ronda de pruebas (Jose, 18-12-2026): «en el mismo hueco, en vertical
 * Propio – Rival, con los eventos en este orden de arriba abajo: Cambio, Gol,
 * Amarilla, Roja, Penalti, En propia, Córner, Falta, Fuera de juego». Y sus
 * decisiones: «Quita “Cambio” de la columna Rival», «sí al autogol del rival que nos
 * suma», y el 19-12: la falta y el fuera de juego del rival en UN toque, sin dorsal
 * («una falta pasa cada dos minutos y nadie va a buscar el dorsal en mitad del
 * partido»); dorsal en todo lo demás. «Añadir evento» se queda debajo, para la
 * asistencia y el tiro.
 *
 * Esto SUSTITUYE a la paleta de «dos pisos» (seis chips arriba, el resto en el
 * formulario porque no cabían en un móvil de 360): la decisión la tomó Jose, y el
 * guard `paleta.test.ts` la cita.
 *
 * Lo que pide cada casilla después del toque:
 *
 *               │ PROPIO                        │ RIVAL
 *   Cambio      │ sale → entra                  │ (no hay)
 *   Gol         │ jugador                       │ dorsal
 *   Amarilla    │ jugador                       │ dorsal
 *   Roja        │ jugador                       │ dorsal
 *   Penalti     │ jugador → resultado           │ dorsal → resultado
 *   En propia   │ jugador (suma al RIVAL)       │ dorsal (nos SUMA, mig 20261134)
 *   Córner      │ — un toque (a favor)          │ — un toque (en contra)
 *   Falta       │ jugador (la comete)           │ — un toque (falta recibida)
 *   Fuera juego │ jugador                       │ — un toque
 *
 * El último toque CONFIRMA: el evento se registra al instante (optimista + cola). No
 * decide red ni gate: eso lo llevan el hook de cola (offline) y la RLS (al subir).
 *
 * QUIÉN SALE EN CADA LISTA NO SE DECIDE AQUÍ: las dos listas (en el campo, pueden
 * entrar) llegan hechas desde `deriveSquad` (core), que conoce las sustituciones, las
 * expulsiones, las ausencias y el régimen de la categoría.
 */
type Cell =
  | 'sub'
  | 'goal'
  | 'yellow_card'
  | 'red_card'
  | 'penalty'
  | 'own_goal'
  | 'corner'
  | 'foul'
  | 'offside';
type Side = 'own' | 'rival';
type Mode = null | { cell: Cell; side: Side };

/** Las filas, en el orden de Jose. `rival: false` = esa casilla no existe. */
const ROWS: { cell: Cell; rival: boolean; tone?: 'y' | 'r' }[] = [
  { cell: 'sub', rival: false },
  { cell: 'goal', rival: true },
  { cell: 'yellow_card', rival: true, tone: 'y' },
  { cell: 'red_card', rival: true, tone: 'r' },
  { cell: 'penalty', rival: true },
  { cell: 'own_goal', rival: true },
  { cell: 'corner', rival: true },
  { cell: 'foul', rival: true },
  { cell: 'offside', rival: true },
];

/** Las casillas que se registran en UN toque, sin segundo paso. */
function oneTap(cell: Cell, side: Side): QuickEntryInput | null {
  if (cell === 'corner') return { kind: 'corner', cornerSide: side === 'own' ? 'for' : 'against' };
  if (side === 'rival' && cell === 'foul') return { kind: 'rival_foul' };
  if (side === 'rival' && cell === 'offside') return { kind: 'rival_offside' };
  return null;
}

/** Un jugador tal y como se pinta en un chip: con lo justo para tocarlo. */
export type ActorChip = { id: string; label: string; dorsal: number | null };

export function QuickEntry({
  enCampo,
  puedenEntrar,
  accent,
  disabled,
  onRegister,
  onMore,
}: {
  /** Quién está en el campo AHORA (ocupantes de los huecos), ya resuelto por core. */
  enCampo: ActorChip[];
  /** Quién puede ENTRAR ahora: suplentes sin estrenar y, si el régimen lo permite,
   *  los que ya salieron. Los expulsados y los ausentes no están en ninguna lista. */
  puedenEntrar: ActorChip[];
  accent: string;
  disabled: boolean;
  onRegister: (input: QuickEntryInput) => void;
  /** Abre el formulario completo (asistencia, tiro…) en el minuto actual. */
  onMore: () => void;
}) {
  const t = useTranslations('');
  const [mode, setMode] = useState<Mode>(null);
  const [subOut, setSubOut] = useState<string | null>(null);
  const [dorsal, setDorsal] = useState('');
  // Penalti propio: primero el jugador, después el resultado. Se guarda el jugador
  // aquí porque el registro no ocurre hasta el segundo toque.
  const [penaltyPlayer, setPenaltyPlayer] = useState<string | null>(null);

  const reset = () => {
    setMode(null);
    setSubOut(null);
    setDorsal('');
    setPenaltyPlayer(null);
  };

  const label = (cell: Cell): string => {
    switch (cell) {
      case 'sub':
        return t('directo.event.substitution');
      case 'own_goal':
        // `partido_directo.own_goal` es del catálogo compartido: la usan también el
        // formulario de alta, la hoja de corrección y la web.
        return t('partido_directo.own_goal');
      default:
        return t(`directo.event.${cell}`);
    }
  };

  const tapCell = (cell: Cell, side: Side) => {
    const directo = oneTap(cell, side);
    if (directo) {
      onRegister(directo);
      reset();
      return;
    }
    const active = mode?.cell === cell && mode.side === side;
    setSubOut(null);
    setDorsal('');
    setPenaltyPlayer(null);
    setMode(active ? null : { cell, side });
  };

  // ── Propio: el jugador ────────────────────────────────────────────────────
  const pickPlayer = (playerId: string) => {
    if (!mode || mode.side !== 'own') return;
    switch (mode.cell) {
      case 'goal':
        onRegister({ kind: 'player_goal', playerId });
        break;
      case 'own_goal':
        onRegister({ kind: 'own_goal', playerId });
        break;
      case 'yellow_card':
      case 'red_card':
        onRegister({ kind: 'card', card: mode.cell, playerId });
        break;
      case 'foul':
        onRegister({ kind: 'foul_committed', playerId });
        break;
      case 'offside':
        onRegister({ kind: 'offside', playerId });
        break;
      case 'penalty':
        // El penalti NO se registra aquí: falta el resultado, y sin él la fila no se
        // puede contar ni como gol ni como fallo. Se guarda el autor y se pregunta.
        setPenaltyPlayer(playerId);
        return;
      default:
        return;
    }
    reset();
  };

  const pickSub = (playerId: string) => {
    if (!subOut) {
      setSubOut(playerId); // 1º el que SALE
      return;
    }
    if (playerId !== subOut) {
      onRegister({ kind: 'substitution', playerOutId: subOut, playerInId: playerId });
    }
    reset();
  };

  // ── Rival: el dorsal ──────────────────────────────────────────────────────
  const dorsalValido = (() => {
    const n = Number.parseInt(dorsal, 10);
    return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
  })();

  const registerRival = () => {
    if (!mode || mode.side !== 'rival' || dorsalValido == null) return;
    switch (mode.cell) {
      case 'goal':
        onRegister({ kind: 'rival_goal', dorsal: dorsalValido });
        break;
      case 'yellow_card':
      case 'red_card':
        onRegister({ kind: 'rival_card', card: mode.cell, dorsal: dorsalValido });
        break;
      case 'own_goal':
        onRegister({ kind: 'rival_own_goal', dorsal: dorsalValido });
        break;
      default:
        return;
    }
    reset();
  };

  const ownPlayerStep =
    mode?.side === 'own' &&
    mode.cell !== 'sub' &&
    !(mode.cell === 'penalty' && penaltyPlayer != null);
  const outcomeStep =
    mode?.cell === 'penalty' &&
    ((mode.side === 'own' && penaltyPlayer != null) || mode.side === 'rival');

  const registerOutcome = (o: PenaltyOutcome) => {
    if (!mode || mode.cell !== 'penalty') return;
    if (mode.side === 'own' && penaltyPlayer != null) {
      onRegister({ kind: 'penalty', playerId: penaltyPlayer, outcome: o });
    } else if (mode.side === 'rival' && dorsalValido != null) {
      onRegister({ kind: 'rival_penalty', dorsal: dorsalValido, outcome: o });
    } else {
      return;
    }
    reset();
  };

  return (
    <View className="rounded-2xl border border-zinc-200 p-4" style={{ gap: 10 }}>
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
          {t('directo_entry.title')}
        </Text>
        {mode ? (
          <Pressable onPress={reset} className="px-2 py-1 active:opacity-60">
            <Text className="text-xs text-zinc-500">{t('directo_entry.cancel')}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Paso 1 — la CASILLA: dos columnas, Propio – Rival. */}
      <View style={{ gap: 6 }}>
        <View className="flex-row gap-2">
          <Text className="flex-1 text-center text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            {t('directo_entry.col_own')}
          </Text>
          <Text className="flex-1 text-center text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            {t('directo.event.rival')}
          </Text>
        </View>
        {ROWS.map((row) => (
          <View key={row.cell} className="flex-row gap-2">
            {(['own', 'rival'] as const).map((side) => {
              if (side === 'rival' && !row.rival) return <View key={side} className="flex-1" />;
              const active = mode?.cell === row.cell && mode.side === side;
              const dot = row.tone === 'y' ? '#f59e0b' : row.tone === 'r' ? '#dc2626' : accent;
              return (
                <Pressable
                  key={side}
                  disabled={disabled}
                  onPress={() => tapCell(row.cell, side)}
                  className="flex-1 flex-row items-center gap-1.5 rounded-xl px-3 py-2 active:opacity-70"
                  style={{
                    borderWidth: 1.5,
                    borderColor: active ? dot : '#e4e4e7',
                    backgroundColor: active ? `${dot}14` : undefined,
                    opacity: disabled ? 0.4 : 1,
                  }}
                >
                  <View className="h-2 w-2 rounded-full" style={{ backgroundColor: dot }} />
                  <Text className="shrink text-sm font-medium text-[#0F1B2E]" numberOfLines={1}>
                    {label(row.cell)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* Paso 2 PROPIO — el jugador (en el campo). */}
      {ownPlayerStep ? (
        <ActorGrid
          title={t('directo_entry.pick_player')}
          players={enCampo}
          onPick={pickPlayer}
          accent={accent}
          empty={t('directo_entry.no_field_players')}
        />
      ) : null}

      {/* CAMBIO — sale, después entra. */}
      {mode?.cell === 'sub' ? (
        <ActorGrid
          title={subOut ? t('directo_entry.pick_in') : t('directo_entry.pick_out')}
          players={(subOut ? puedenEntrar : enCampo).filter((p) => p.id !== subOut)}
          onPick={pickSub}
          accent={accent}
          empty={subOut ? t('directo_entry.no_bench') : t('directo_entry.no_field_players')}
        />
      ) : null}

      {/* Paso 2 RIVAL — el dorsal. En el penalti, el botón es el resultado. */}
      {mode?.side === 'rival' ? (
        <View style={{ gap: 8 }}>
          <Text className="text-xs text-zinc-400">{t('directo_entry.rival_dorsal')}</Text>
          <View className="flex-row items-center gap-2">
            <TextInput
              value={dorsal}
              onChangeText={(v) => setDorsal(v.replace(/[^0-9]/g, '').slice(0, 2))}
              keyboardType="number-pad"
              placeholder="0"
              maxLength={2}
              className="w-20 rounded-xl border border-zinc-200 px-3 py-2 text-center text-base text-[#0F1B2E]"
            />
            {mode.cell !== 'penalty' ? (
              <Pressable
                onPress={registerRival}
                disabled={dorsalValido == null}
                className="rounded-xl px-4 py-2.5 active:opacity-70"
                style={{ backgroundColor: accent, opacity: dorsalValido != null ? 1 : 0.4 }}
              >
                <Text className="text-sm font-semibold text-white">
                  {t('directo_entry.register_rival')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* PENALTI — el resultado, que es lo que decide el marcador. En el del rival no
          se puede tocar hasta que hay dorsal. */}
      {outcomeStep ? (
        <View style={{ gap: 6 }}>
          <Text className="text-xs text-zinc-400">
            {t('partido_directo.timeline.field_outcome')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {PENALTY_OUTCOMES.map((o) => {
              const listo = mode?.side === 'own' || dorsalValido != null;
              return (
                <Pressable
                  key={o}
                  disabled={!listo}
                  onPress={() => registerOutcome(o)}
                  className="rounded-xl border border-zinc-200 px-3 py-2 active:opacity-70"
                  style={{ borderLeftWidth: 3, borderLeftColor: accent, opacity: listo ? 1 : 0.4 }}
                >
                  <Text className="text-sm text-[#0F1B2E]">
                    {t(`partido_directo.penalty_outcome.${o}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* «Añadir evento»: el formulario completo, para lo que no está en la tabla
          (asistencia y tiro, decisión del 19-12). Abre en el minuto del reloj, y es
          la ÚNICA puerta a ese formulario cuando el acta está vacía. */}
      {mode === null ? (
        <Pressable
          disabled={disabled}
          onPress={onMore}
          className="self-start rounded-xl border border-dashed border-zinc-300 px-3 py-2 active:opacity-70"
          style={{ opacity: disabled ? 0.4 : 1 }}
        >
          <Text className="text-sm text-zinc-500">{t('partido_directo.timeline.add')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Chip de un jugador de la plantilla. Exportado: lo reusa la hoja de corrección. */
export function rosterChip(
  r: LineupRosterPlayer,
  t: (key: string) => string,
): { id: string; label: string; dorsal: number | null } {
  const name = `${r.firstName} ${r.lastName}`.trim();
  return { id: r.playerId, label: name || t('directo_entry.player'), dorsal: r.dorsal };
}

/**
 * Rejilla de actores. Exportada porque la hoja de corrección elige jugador igual que
 * la entrada rápida: una segunda rejilla sería la misma pantalla escrita dos veces.
 * `disabled` es aditivo (por defecto false) y lo necesita el write-guard: sin red los
 * chips SE VEN, atenuados, en vez de desaparecer.
 */
export function ActorGrid({
  title,
  players,
  onPick,
  accent,
  empty,
  disabled = false,
}: {
  title: string;
  players: { id: string; label: string; dorsal: number | null }[];
  onPick: (id: string) => void;
  accent: string;
  empty: string;
  disabled?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text className="text-xs text-zinc-400">{title}</Text>
      {players.length === 0 ? (
        <Text className="py-2 text-sm text-zinc-400">{empty}</Text>
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {players.map((p) => (
            <Pressable
              key={p.id}
              disabled={disabled}
              onPress={() => onPick(p.id)}
              className="flex-row items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-2 active:opacity-70"
              style={{ borderLeftWidth: 3, borderLeftColor: accent, opacity: disabled ? 0.4 : 1 }}
            >
              {p.dorsal != null ? (
                <Text className="text-xs font-bold text-zinc-400 tabular-nums">{p.dorsal}</Text>
              ) : null}
              <Text className="text-sm text-[#0F1B2E]" numberOfLines={1}>
                {p.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
