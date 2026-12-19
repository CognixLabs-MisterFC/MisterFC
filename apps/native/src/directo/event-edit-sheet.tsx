import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { canBeOwnGoal, canBeRivalOwnGoal } from '@misterfc/core';
import type { EventEditAvailability, EventEditError, LineupRosterPlayer } from '@misterfc/core';
import { useTranslations } from '@/locale/provider';
import { ActorGrid, rosterChip } from './quick-entry';

/**
 * Error de una corrección o de un alta → clave de cadena. Hermano de `errorKeyFor`
 * del reloj. Vive aquí, y exportado, porque lo usan las DOS superficies del acta: la
 * hoja de corrección y la carga en cadena. Escrito dos veces se desincroniza, y la
 * forma en que se nota es la peor: una frase que no corresponde al fallo.
 */
export function editErrorKeyFor(e: EventEditError): string {
  switch (e) {
    case 'forbidden':
      return 'directo_control.err_forbidden';
    case 'not_editable':
      return 'directo_edit.not_editable';
    case 'not_found':
      return 'directo_edit.errors.not_found';
    case 'no_period':
      return 'directo_edit.errors.no_period';
    case 'player_not_in_team':
      return 'directo_edit.errors.player_not_in_team';
    case 'invalid':
      return 'directo_edit.errors.invalid';
    default:
      return 'directo_edit.errors.generic';
  }
}

/**
 * CORREGIR un evento del directo desde la app: borrar, cambiar el minuto, cambiar el
 * actor. Hasta ahora esto solo existía en web, así que un gol apuntado al jugador
 * equivocado obligaba a abrir el ordenador.
 *
 * SOLO CON RED (write-guard de la casa, el mismo de la alineación y del reloj): los
 * botones SE VEN y avisan de que hace falta conexión, en vez de desaparecer. Una
 * corrección no se encola — las tres operaciones leen la fila en el servidor antes de
 * escribir, y la cola está diseñada para altas idempotentes, no para ediciones
 * ordenadas.
 *
 * Esta hoja NO decide si se puede: recibe `availability` ya calculada por
 * `eventEditAvailability` (core, con sus tests). Aquí solo se pinta y se recoge lo que
 * el entrenador toca.
 *
 * El borrado va en DOS toques (`Borrar evento` → `Sí, borrar`) y no con un diálogo del
 * sistema: es la misma figura que `reopen_confirm` en el control del reloj, y mantiene
 * la confirmación dentro de la hoja, donde el entrenador está mirando.
 */
export function EventEditSheet({
  evento,
  roster,
  availability,
  accent,
  busy,
  errorKey,
  onDelete,
  onMinute,
  onActor,
  onAdd,
  onClose,
}: {
  evento: { id: string; type: string; side: 'own' | 'rival'; displayMinute: number };
  roster: LineupRosterPlayer[];
  availability: EventEditAvailability;
  accent: string;
  busy: boolean;
  errorKey: string | null;
  onDelete: () => void;
  onMinute: (minute: number) => void;
  onActor: (actor: { playerId?: string; rivalDorsal?: number }) => void;
  /** Abrir el alta de un evento olvidado. Sin ella, la hoja no ofrece añadir. */
  onAdd?: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('');
  const [minuto, setMinuto] = useState(String(evento.displayMinute));
  const [dorsal, setDorsal] = useState('');
  const [confirmando, setConfirmando] = useState(false);

  // Solo se escribe con 'edit'. Con 'offline' los controles se ven, deshabilitados y
  // con su aviso; con los otros dos la hoja ni ofrece la operación.
  const puede = availability === 'edit' && !busy;
  const atenuado = { opacity: puede ? 1 : 0.4 };

  const guardarMinuto = () => {
    const n = Number.parseInt(minuto, 10);
    // El rango lo vuelve a comprobar el esquema de core; aquí solo se evita mandar
    // una llamada que ya se sabe inválida.
    if (Number.isInteger(n) && n >= 0 && n <= 130) onMinute(n);
  };

  const guardarDorsal = () => {
    const n = Number.parseInt(dorsal, 10);
    if (Number.isInteger(n) && n >= 1 && n <= 99) onActor({ rivalDorsal: n });
  };

  return (
    <View className="rounded-2xl border border-zinc-200 p-4" style={{ gap: 12 }}>
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
          {`${t('directo_edit.title')} · ${t(`directo.event.${evento.type}`)} ${t('directo.minute', { minute: evento.displayMinute })}`}
        </Text>
        <Pressable onPress={onClose} className="px-2 py-1 active:opacity-60">
          <Text className="text-xs text-zinc-500">{t('directo_entry.cancel')}</Text>
        </Pressable>
      </View>

      {/* El aviso dice CUÁL de los dos casos es, no la misma frase para los dos. */}
      {availability === 'no_permission' ? (
        <Banner text={t('directo_control.no_permission')} />
      ) : availability === 'not_editable' ? (
        <Banner text={t('directo_edit.not_editable')} />
      ) : availability === 'offline' ? (
        <Banner text={t('directo_edit.offline')} />
      ) : null}

      {errorKey ? (
        <View className="rounded-xl bg-red-50 px-4 py-2">
          <Text className="text-center text-xs text-red-600">{t(errorKey)}</Text>
        </View>
      ) : null}

      {availability === 'no_permission' || availability === 'not_editable' ? null : (
        <>
          {/* ── Minuto ── */}
          <View style={{ gap: 6 }}>
            <Text className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
              {t('partido_directo.timeline.field_minute')}
            </Text>
            <View className="flex-row items-center gap-2">
              <TextInput
                value={minuto}
                onChangeText={setMinuto}
                editable={puede}
                keyboardType="number-pad"
                maxLength={3}
                className="w-20 rounded-xl border border-zinc-200 px-3 py-2 text-center text-sm"
                style={atenuado}
              />
              <Pressable
                disabled={!puede}
                onPress={guardarMinuto}
                className="rounded-full px-4 py-2 active:opacity-70"
                style={{ backgroundColor: accent, ...atenuado }}
              >
                <Text className="text-sm font-semibold text-white">
                  {t('partido_directo.timeline.save_minute')}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* ── Actor: jugador propio; dorsal si el evento es del rival, y además
                 jugador NUESTRO si ese evento del rival es un gol (autogol) ── */}
          {evento.side === 'own' ? (
            <View style={{ gap: 12 }}>
              {/* La MISMA rejilla de la entrada rápida (`ActorGrid` + `rosterChip`): el
                  entrenador elige jugador igual que cuando lo apunta. */}
              <ActorGrid
                title={t('directo_entry.pick_player')}
                players={roster.map((r) => rosterChip(r, t))}
                onPick={(playerId) => onActor({ playerId })}
                accent={accent}
                empty={t('directo_entry.no_field_players')}
                disabled={!puede}
              />

              {/* AUTOGOL DEL RIVAL (mig 20261134000000): un GOL nuestro también puede
                  haberlo metido uno del rival en su puerta. Espejo del bloque de abajo:
                  la corrección va en los dos sentidos y core apaga el actor que sale. */}
              {canBeRivalOwnGoal(evento) ? (
                <View style={{ gap: 6 }}>
                  <Text className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    {`${t('partido_directo.own_goal')} · ${t('directo.event.rival')}`}
                  </Text>
                  <View className="flex-row items-center gap-2">
                    <TextInput
                      value={dorsal}
                      onChangeText={setDorsal}
                      editable={puede}
                      keyboardType="number-pad"
                      maxLength={2}
                      className="w-20 rounded-xl border border-zinc-200 px-3 py-2 text-center text-sm"
                      style={atenuado}
                    />
                    <Pressable
                      disabled={!puede}
                      onPress={guardarDorsal}
                      className="rounded-full px-4 py-2 active:opacity-70"
                      style={{ backgroundColor: accent, ...atenuado }}
                    >
                      <Text className="text-sm font-semibold text-white">
                        {t('partido_directo.timeline.save_dorsal')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              <Text className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                {t('partido_directo.timeline.field_dorsal')}
              </Text>
              <View className="flex-row items-center gap-2">
                <TextInput
                  value={dorsal}
                  onChangeText={setDorsal}
                  editable={puede}
                  keyboardType="number-pad"
                  maxLength={2}
                  className="w-20 rounded-xl border border-zinc-200 px-3 py-2 text-center text-sm"
                  style={atenuado}
                />
                <Pressable
                  disabled={!puede}
                  onPress={guardarDorsal}
                  className="rounded-full px-4 py-2 active:opacity-70"
                  style={{ backgroundColor: accent, ...atenuado }}
                >
                  <Text className="text-sm font-semibold text-white">
                    {t('partido_directo.timeline.save_dorsal')}
                  </Text>
                </Pressable>
              </View>

              {/* AUTOGOL: un GOL del rival también puede haberlo marcado uno de los
                  nuestros. Las dos opciones conviven porque la corrección va en los
                  dos sentidos —era de ellos y es nuestro, o al revés— y core apaga
                  el actor que sale (`actorPatchFor`): la fila nunca acaba con dos. */}
              {canBeOwnGoal(evento) ? (
                <ActorGrid
                  title={t('partido_directo.own_goal')}
                  players={roster.map((r) => rosterChip(r, t))}
                  onPick={(playerId) => onActor({ playerId })}
                  accent={accent}
                  empty={t('directo_entry.no_field_players')}
                  disabled={!puede}
                />
              ) : null}
            </View>
          )}

          {/* ── Añadir un evento OLVIDADO. No es una corrección de ESTA fila: es el alta
                 de otra, y arranca en el minuto de la que se está mirando. ── */}
          {onAdd ? (
            <Pressable
              disabled={!puede}
              onPress={onAdd}
              className="self-start rounded-full border px-4 py-2 active:opacity-70"
              style={{ borderColor: accent, ...atenuado }}
            >
              <Text className="text-sm font-semibold" style={{ color: accent }}>
                {t('partido_directo.timeline.add')}
              </Text>
            </Pressable>
          ) : null}

          {/* ── Borrar, en dos toques ── */}
          <Pressable
            disabled={!puede}
            onPress={() => {
              if (confirmando) onDelete();
              else setConfirmando(true);
            }}
            className="self-start rounded-full border border-red-200 px-4 py-2 active:opacity-70"
            style={atenuado}
          >
            <Text className="text-sm font-semibold text-red-600">
              {confirmando
                ? t('directo_edit.delete_confirm')
                : t('partido_directo.timeline.delete')}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

function Banner({ text }: { text: string }) {
  return (
    <View className="rounded-xl bg-amber-50 px-4 py-2">
      <Text className="text-center text-xs text-amber-700">{text}</Text>
    </View>
  );
}
