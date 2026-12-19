import { useState } from 'react';
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import RNDateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import {
  clubScopedCacheKey,
  getClubTeamsFromClient,
  getStaffTeamsFromClient,
  type AppEventType,
} from '@misterfc/core';
import { useApp } from '@/auth/context';
import { useCached } from '@/data/use-cached';
import { useIsOnline } from '@/data/connectivity';
import { invalidateAfterWrite } from '@/data/cache-resources';
import { callServerEndpoint } from '@/lib/server-api';
import { reportDataError } from '@/lib/report-error';
import { whilePending } from '@/lib/while-pending';
import { EmptyState, LoadingScreen, OfflineBanner, ScreenTitle } from '@/ui/feedback';
import { KeyboardScrollView } from '@/ui/keyboard';
import { useTranslations } from '@/locale/provider';
import { BRAND } from '@/theme';
import {
  NEW_EVENT_TYPES,
  buildNewEventBody,
  dayPartsOf,
  timePartsOf,
  typeHasOpponent,
  type DayParts,
  type NewEventError,
  type TimeParts,
} from './new-event';

/**
 * Punto 1 (ronda de pruebas) — «Nuevo evento» en la app: UN evento SUELTO de UN
 * equipo. Lo abren el Calendario del cuerpo técnico (`area='staff'`, SUS equipos:
 * `getStaffTeamsFromClient`) y el de dirección (`area='direction'`, todos los del
 * club: `getClubTeamsFromClient`). Decisiones de Jose, 19-12-2026: «el director
 * también crea eventos»; selector NATIVO de fecha y hora («Teclear fechas en el móvil
 * da errores»).
 *
 * Envía a `/api/events/create` con Bearer; el GATE es la RLS del servidor (403 →
 * mensaje). Write-guard: sin red el botón está apagado. Un entreno en festivo creado
 * por quien no aprueba queda PENDIENTE (misma regla que la web) y se dice al volver.
 */

type Team = { teamId: string; name: string; color: string };

const TYPE_LABEL: Record<AppEventType, string> = {
  training: 'calendario.types.training',
  match: 'calendario.types.match',
  friendly: 'calendario.types.friendly',
  other: 'calendario.types.other',
};

const FORM_ERROR: Record<NewEventError, string> = {
  team_required: 'calendario.app_new.errors.team_required',
  title_required: 'calendario.app_new.errors.title_required',
  date_required: 'calendario.app_new.errors.date_required',
  start_required: 'calendario.app_new.errors.start_required',
  end_before_start: 'calendario.app_new.errors.end_before_start',
  invalid: 'calendario.dialog.errors.invalid_input',
};

/** Error del servidor → clave. Lo no previsto cae en el genérico de guardar. */
const SERVER_ERROR: Record<string, string> = {
  forbidden: 'calendario.dialog.errors.forbidden',
  team_not_found: 'calendario.dialog.errors.cross_club',
  cross_club: 'calendario.dialog.errors.cross_club',
  invalid_input: 'calendario.dialog.errors.invalid_input',
};

const pad = (n: number) => String(n).padStart(2, '0');

function partsToDate(day: DayParts | null, time: TimeParts | null): Date {
  const now = new Date();
  return new Date(
    day?.year ?? now.getFullYear(),
    day?.month ?? now.getMonth(),
    day?.day ?? now.getDate(),
    time?.hour ?? 18,
    time?.minute ?? 0,
  );
}

/**
 * Campo de fecha u hora con el selector NATIVO. Android: diálogo del sistema al
 * pulsar. iOS: el selector compacto, que ya es un botón que abre el suyo.
 */
function PickerField({
  mode,
  label,
  valueText,
  value,
  onPick,
  onClear,
  clearLabel,
}: {
  mode: 'date' | 'time';
  label: string;
  valueText: string | null;
  value: Date;
  onPick: (d: Date) => void;
  onClear?: () => void;
  clearLabel?: string;
}) {
  const t = useTranslations('');
  const openAndroid = () =>
    DateTimePickerAndroid.open({
      value,
      mode,
      is24Hour: true,
      onValueChange: (_e, d) => onPick(d),
    });

  return (
    <View className="gap-1">
      <Text className="text-sm font-semibold text-zinc-700">{label}</Text>
      <View className="flex-row items-center gap-3">
        {Platform.OS === 'ios' ? (
          <RNDateTimePicker
            value={value}
            mode={mode}
            display="compact"
            locale="es-ES"
            onValueChange={(_e, d) => onPick(d)}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={openAndroid}
            className="rounded-lg border border-zinc-300 px-3 py-2"
          >
            <Text className="text-base text-[#0F1B2E]">
              {valueText ??
                t(
                  mode === 'date' ? 'calendario.app_new.pick_date' : 'calendario.app_new.pick_time',
                )}
            </Text>
          </Pressable>
        )}
        {onClear && valueText ? (
          <Pressable accessibilityRole="button" onPress={onClear}>
            <Text className="text-sm text-zinc-500 underline">{clearLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function NuevoEventoScreen({ area }: { area: 'staff' | 'direction' }) {
  const t = useTranslations('');
  const router = useRouter();
  const online = useIsOnline();
  const { activeClub, theme } = useApp();
  const clubId = activeClub?.club.id ?? null;
  const membershipId = activeClub?.membershipId ?? null;
  const accent = theme?.color ?? BRAND.navy;

  // Misma caché que «Mis equipos» (staff) y que el picker de anuncios (dirección).
  const {
    data: teamsData,
    fromCache,
    loading,
  } = useCached<Team[]>(
    clubScopedCacheKey(area === 'staff' ? 'staff-teams' : 'club-teams', clubId ?? 'none'),
    async (sb) => {
      if (!clubId) return [];
      if (area === 'direction') return getClubTeamsFromClient(sb, clubId);
      if (!membershipId) return [];
      return getStaffTeamsFromClient(sb, { membershipId, clubId }, (e) =>
        reportDataError('staff-teams', e),
      );
    },
  );
  const teams = teamsData ?? [];

  const [type, setType] = useState<AppEventType>('training');
  const [pickedTeam, setPickedTeam] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<DayParts | null>(null);
  const [start, setStart] = useState<TimeParts | null>(null);
  const [end, setEnd] = useState<TimeParts | null>(null);
  const [location, setLocation] = useState('');
  const [opponent, setOpponent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Un solo equipo → va ya puesto (propuesta aceptada por Jose el 19-12).
  const teamId = pickedTeam ?? (teams.length === 1 ? teams[0]!.teamId : null);

  if (loading) return <LoadingScreen />;
  if (teams.length === 0) return <EmptyState message={t('calendario.app_new.no_teams')} />;

  const save = async () => {
    if (!online || busy) return; // write-guard
    setError(null);
    const built = buildNewEventBody({
      type,
      teamId,
      title,
      date,
      start,
      end,
      location,
      opponent,
    });
    if (!built.ok) {
      setError(t(FORM_ERROR[built.error]));
      return;
    }
    await whilePending(setBusy, async () => {
      try {
        const r = await callServerEndpoint('/api/events/create', { body: built.body });
        const j = (await r.json().catch(() => ({}))) as {
          error?: string;
          approvalStatus?: string | null;
        };
        if (!r.ok) {
          setError(t(SERVER_ERROR[j.error ?? ''] ?? 'calendario.dialog.errors.db'));
          return;
        }
        void invalidateAfterWrite('createEvent');
        if (j.approvalStatus === 'pending') {
          // Lo lee quien lo creó: su entreno en festivo no cuenta hasta que dirección lo apruebe.
          Alert.alert(t('calendario.app_new.created'), t('calendario.approval.pending_note'));
        }
        router.back();
      } catch {
        setError(t('calendario.app_new.offline'));
      }
    });
  };

  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1.5 ${on ? 'border-transparent' : 'border-zinc-300'}`;

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache || !online} />
      <KeyboardScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
        <ScreenTitle>{t('calendario.dialog.new_title')}</ScreenTitle>

        <View className="gap-1">
          <Text className="text-sm font-semibold text-zinc-700">
            {t('calendario.dialog.field.type')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {NEW_EVENT_TYPES.map((ty) => (
              <Pressable
                key={ty}
                accessibilityRole="button"
                accessibilityState={{ selected: ty === type }}
                onPress={() => setType(ty)}
                className={chip(ty === type)}
                style={ty === type ? { backgroundColor: accent } : undefined}
              >
                <Text className={ty === type ? 'font-semibold text-white' : 'text-zinc-700'}>
                  {t(TYPE_LABEL[ty])}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {teams.length > 1 ? (
          <View className="gap-1">
            <Text className="text-sm font-semibold text-zinc-700">
              {t('calendario.dialog.target.team')}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {teams.map((tm) => (
                <Pressable
                  key={tm.teamId}
                  accessibilityRole="button"
                  accessibilityState={{ selected: tm.teamId === teamId }}
                  onPress={() => setPickedTeam(tm.teamId)}
                  className={chip(tm.teamId === teamId)}
                  style={tm.teamId === teamId ? { backgroundColor: tm.color || accent } : undefined}
                >
                  <Text
                    className={tm.teamId === teamId ? 'font-semibold text-white' : 'text-zinc-700'}
                  >
                    {tm.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <Text className="text-sm text-zinc-500">
            {t('calendario.dialog.target.team')}: {teams[0]!.name}
          </Text>
        )}

        <View className="gap-1">
          <Text className="text-sm font-semibold text-zinc-700">
            {t('calendario.dialog.field.title')}
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            maxLength={200}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-base text-[#0F1B2E]"
          />
        </View>

        <PickerField
          mode="date"
          label={t('calendario.app_new.date')}
          valueText={date ? `${pad(date.day)}/${pad(date.month + 1)}/${date.year}` : null}
          value={partsToDate(date, start)}
          onPick={(d) => setDate(dayPartsOf(d))}
        />
        <PickerField
          mode="time"
          label={t('calendario.dialog.field.starts_at')}
          valueText={start ? `${pad(start.hour)}:${pad(start.minute)}` : null}
          value={partsToDate(date, start)}
          onPick={(d) => setStart(timePartsOf(d))}
        />
        <PickerField
          mode="time"
          label={t('calendario.dialog.field.ends_at')}
          valueText={end ? `${pad(end.hour)}:${pad(end.minute)}` : null}
          value={partsToDate(date, end ?? start)}
          onPick={(d) => setEnd(timePartsOf(d))}
          onClear={() => setEnd(null)}
          clearLabel={t('calendario.app_new.no_end')}
        />

        <View className="gap-1">
          <Text className="text-sm font-semibold text-zinc-700">
            {t('calendario.dialog.field.location_name')}
          </Text>
          <TextInput
            value={location}
            onChangeText={setLocation}
            maxLength={160}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-base text-[#0F1B2E]"
          />
        </View>

        {typeHasOpponent(type) ? (
          <View className="gap-1">
            <Text className="text-sm font-semibold text-zinc-700">
              {t('calendario.dialog.field.opponent_name')}
            </Text>
            <TextInput
              value={opponent}
              onChangeText={setOpponent}
              maxLength={120}
              className="rounded-lg border border-zinc-300 px-3 py-2 text-base text-[#0F1B2E]"
            />
          </View>
        ) : null}

        {error ? <Text className="text-sm text-red-600">{error}</Text> : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !online || busy }}
          disabled={!online || busy}
          onPress={() => void save()}
          className="items-center rounded-xl py-3"
          style={{ backgroundColor: accent, opacity: !online || busy ? 0.5 : 1 }}
        >
          <Text className="text-base font-bold text-white">{t('calendario.dialog.save')}</Text>
        </Pressable>
      </KeyboardScrollView>
    </View>
  );
}
