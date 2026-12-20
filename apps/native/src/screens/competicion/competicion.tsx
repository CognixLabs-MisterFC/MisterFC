import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  clubScopedCacheKey,
  teamScopedCacheKey,
  type FilaDelIndice,
  type JornadaVista,
  type SancionDeGrupo,
  type Signo,
  type VistaDelEquipo,
} from '@misterfc/core';
import { useApp } from '@/auth/context';
import { useSpectatorPlayer } from '@/auth/spectator-player';
import { useCached } from '@/data/use-cached';
import { OfflineBanner, EmptyState, LoadingScreen, ScreenTitle } from '@/ui/feedback';
import { useTranslations } from '@/locale/provider';
import { BRAND } from '@/theme';
import { ListCard } from '@/screens/staff/hub-parts';
import { hrefFor, type ChromeArea } from '@/nav/config';
import {
  fechaDeGrupo,
  leerIndice,
  leerVista,
  lineaDelIndice,
  teamIdValido,
  type VistaLeida,
} from '@/competicion/competicion';

/**
 * Competición en la app (decisión de Jose, 19-12-2026), como `/competicion` de la web:
 * el índice (cada equipo del club con su posición, sus puntos y su último resultado) y
 * la pantalla de un equipo (clasificación con su fila resaltada, partidos del grupo
 * jornada a jornada y sus sanciones). Todo lo calcula core; aquí solo se pinta.
 *
 * Área-neutral: lo montan family, staff, direction y spectator. Las tres primeras leen
 * el club ACTIVO; el seguidor, el club del jugador que sigue. La RLS de los grupos deja
 * leer a cualquier miembro o seguidor del club.
 *
 * Un fallo de lectura LANZA: así la caché offline sirve lo último bueno con su banner,
 * y si no hay nada guardado la pantalla dice que no se ha podido cargar — nunca «no hay
 * datos».
 */

export const COMPETICION_EQUIPO_ROUTE = 'competicion-equipo';

type T = ReturnType<typeof useTranslations>;

/** El club de la pantalla en las áreas con club activo. */
function useClubActivo(): string | null {
  const { activeClub } = useApp();
  return activeClub?.club.id ?? null;
}

/** El club de la pantalla para el seguidor: el del jugador que sigue. */
function useClubDelSeguido(): string | null {
  const { activePlayer } = useSpectatorPlayer();
  return activePlayer?.clubId ?? null;
}

// ── Índice ─────────────────────────────────────────────────────────────────────

export function CompeticionIndiceScreen({ area }: { area: Exclude<ChromeArea, 'spectator'> }) {
  return <Indice area={area} clubId={useClubActivo()} />;
}

export function CompeticionIndiceSeguidorScreen() {
  return <Indice area="spectator" clubId={useClubDelSeguido()} />;
}

function Indice({ area, clubId }: { area: ChromeArea; clubId: string | null }) {
  const t = useTranslations('');
  const { theme } = useApp();
  const router = useRouter();
  const accent = theme?.color ?? BRAND.navy;
  const { data, fromCache, loading } = useCached<FilaDelIndice[]>(
    clubScopedCacheKey('competicion', clubId ?? 'none'),
    (sb) => (clubId ? leerIndice(sb, clubId) : Promise.resolve([])),
  );

  if (loading) return <LoadingScreen />;
  if (data === null) return <ErrorDeLectura fromCache={fromCache} />;

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
        <ScreenTitle>{t('competicion.title')}</ScreenTitle>
        {data.length === 0 && (
          <Text className="text-sm text-zinc-400">{t('competicion.empty')}</Text>
        )}
        {data.map((f) => (
          <ListCard
            key={f.teamId}
            accent={accent}
            onPress={
              f.estado === 'sin_vincular'
                ? undefined
                : () =>
                    router.push({
                      pathname: hrefFor(area, COMPETICION_EQUIPO_ROUTE),
                      params: { teamId: f.teamId },
                    })
            }
          >
            <View className="flex-row items-center gap-3">
              <View className="flex-1">
                <Text className="text-base font-bold text-[#0F1B2E]" numberOfLines={1}>
                  {f.nombre}
                </Text>
                <Text className="text-sm text-zinc-500">
                  {t(lineaDelIndice(f).clave, lineaDelIndice(f).valores)}
                </Text>
              </View>
              {f.ultimo && (
                <View className="items-end gap-1">
                  <View className="flex-row items-center gap-2">
                    <SignoResultado signo={f.ultimo.signo} />
                    <Text className="text-sm font-semibold text-[#0F1B2E]">
                      {f.ultimo.golesAFavor}-{f.ultimo.golesEnContra}
                    </Text>
                  </View>
                  <Text className="max-w-[140px] text-xs text-zinc-500" numberOfLines={1}>
                    {t(
                      f.ultimo.enCasa ? 'competicion.index.vs_home' : 'competicion.index.vs_away',
                      {
                        rival: f.ultimo.rival,
                      },
                    )}
                  </Text>
                </View>
              )}
            </View>
          </ListCard>
        ))}
      </ScrollView>
    </View>
  );
}

// ── Equipo ─────────────────────────────────────────────────────────────────────

export function CompeticionEquipoScreen({ teamId }: { teamId: string | null }) {
  return <Equipo clubId={useClubActivo()} teamId={teamId} />;
}

export function CompeticionEquipoSeguidorScreen({ teamId }: { teamId: string | null }) {
  return <Equipo clubId={useClubDelSeguido()} teamId={teamId} />;
}

function Equipo({ clubId, teamId: teamIdCrudo }: { clubId: string | null; teamId: string | null }) {
  const t = useTranslations('');
  // El teamId llega por la URL y va a la clave de caché, que solo admite [A-Za-z0-9_.-]
  // (lanza si no): uno que no sea un uuid se trata como ausente → «no encontrado».
  const teamId = teamIdValido(teamIdCrudo);
  const { data, fromCache, loading } = useCached<VistaLeida>(
    teamScopedCacheKey('competicion-equipo', clubId ?? 'none', teamId ?? 'none'),
    (sb) =>
      clubId && teamId
        ? leerVista(sb, clubId, teamId)
        : Promise.resolve<VistaLeida>({ encontrado: false }),
  );

  if (loading) return <LoadingScreen />;
  if (data === null) return <ErrorDeLectura fromCache={fromCache} />;
  if (!data.encontrado) return <EmptyState message={t('competicion.team.not_found')} />;
  const vista = data.vista;

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <ScreenTitle>{vista.equipo.nombre}</ScreenTitle>
        {vista.estado !== 'con_datos' ? (
          <Text className="px-4 text-sm text-zinc-500">
            {vista.estado === 'sin_datos'
              ? t('competicion.team.no_data')
              : t('competicion.team.not_linked')}
          </Text>
        ) : (
          <View style={{ gap: 20 }}>
            <Clasificacion vista={vista} t={t} />
            <Seccion titulo={t('competicion.team.rounds')}>
              {vista.jornadas.length === 0 ? (
                <Text className="text-sm text-zinc-500">{t('competicion.team.no_matches')}</Text>
              ) : (
                vista.jornadas.map((j) => <Jornada key={j.jornada} jornada={j} t={t} />)
              )}
            </Seccion>
            <Seccion titulo={t('competicion.team.sanctions')}>
              {vista.sanciones.length === 0 ? (
                <Text className="text-sm text-zinc-500">{t('competicion.team.no_sanctions')}</Text>
              ) : (
                vista.sanciones.map((s) => <Sancion key={s.id} sancion={s} t={t} />)
              )}
            </Seccion>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <View className="px-4" style={{ gap: 8 }}>
      <Text className="text-base font-semibold text-[#0F1B2E]">{titulo}</Text>
      {children}
    </View>
  );
}

const COLUMNAS = ['played', 'won', 'drawn', 'lost', 'goals_for', 'goals_against'] as const;

function Clasificacion({ vista, t }: { vista: VistaDelEquipo; t: T }) {
  return (
    <Seccion titulo={t('competicion.team.standings')}>
      {vista.clasificacion.length === 0 ? (
        <Text className="text-sm text-zinc-500">{t('competicion.team.no_standings')}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View className="flex-row border-b border-zinc-200 py-1">
              <Celda ancho={28} texto={t('competicion.cols.position')} cabecera />
              <Celda ancho={150} texto={t('competicion.cols.team')} cabecera izquierda />
              {COLUMNAS.map((c) => (
                <Celda key={c} ancho={34} texto={t(`competicion.cols.${c}`)} cabecera />
              ))}
              <Celda ancho={38} texto={t('competicion.cols.points')} cabecera />
            </View>
            {vista.clasificacion.map((f) => (
              <View
                key={f.position}
                className="flex-row border-b border-zinc-100 py-1.5"
                style={f.esEste ? { backgroundColor: `${BRAND.green}1A` } : undefined}
              >
                <Celda ancho={28} texto={String(f.position)} negrita={f.esEste} />
                <Celda ancho={150} texto={f.team_name} izquierda negrita={f.esEste} />
                <Celda ancho={34} texto={String(f.played)} negrita={f.esEste} />
                <Celda ancho={34} texto={String(f.won)} negrita={f.esEste} />
                <Celda ancho={34} texto={String(f.drawn)} negrita={f.esEste} />
                <Celda ancho={34} texto={String(f.lost)} negrita={f.esEste} />
                <Celda ancho={34} texto={String(f.goals_for)} negrita={f.esEste} />
                <Celda ancho={34} texto={String(f.goals_against)} negrita={f.esEste} />
                <Celda ancho={38} texto={String(f.points)} negrita />
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </Seccion>
  );
}

function Celda({
  ancho,
  texto,
  cabecera,
  izquierda,
  negrita,
}: {
  ancho: number;
  texto: string;
  cabecera?: boolean;
  izquierda?: boolean;
  negrita?: boolean;
}) {
  return (
    <Text
      numberOfLines={1}
      style={{ width: ancho, textAlign: izquierda ? 'left' : 'right', paddingHorizontal: 3 }}
      className={
        cabecera
          ? 'text-xs font-semibold text-zinc-500'
          : negrita
            ? 'text-sm font-bold text-[#0F1B2E]'
            : 'text-sm text-[#0F1B2E]'
      }
    >
      {texto}
    </Text>
  );
}

function Jornada({ jornada, t }: { jornada: JornadaVista; t: T }) {
  return (
    <View style={{ gap: 2 }}>
      <Text className="text-xs font-semibold uppercase text-zinc-500">
        {t('competicion.team.round', { n: jornada.jornada })}
      </Text>
      {jornada.partidos.map((p) => {
        const jugado = p.status === 'jugado' && p.home_goals !== null && p.away_goals !== null;
        const centro = jugado
          ? `${p.home_goals} - ${p.away_goals}`
          : p.status === 'aplazado' || p.status === 'suspendido'
            ? t(`competicion.status.${p.status}`)
            : p.kickoff_time
              ? p.kickoff_time.slice(0, 5)
              : t('competicion.status.pendiente');
        return (
          <View
            key={p.id}
            className="rounded-md px-2 py-1.5"
            style={p.esDelEquipo ? { backgroundColor: `${BRAND.green}1A` } : undefined}
          >
            <Text className="text-xs text-zinc-500">
              {p.match_date ? fechaDeGrupo(t, p.match_date) : '—'}
            </Text>
            <View className="flex-row items-center gap-2">
              <Text
                className={`flex-1 text-right text-sm text-[#0F1B2E] ${p.esDelEquipo ? 'font-bold' : ''}`}
                numberOfLines={1}
              >
                {p.home_team_name}
              </Text>
              <Text
                style={{ minWidth: 56, textAlign: 'center' }}
                className={
                  jugado ? 'text-sm font-semibold text-[#0F1B2E]' : 'text-xs text-zinc-500'
                }
              >
                {centro}
              </Text>
              <Text
                className={`flex-1 text-sm text-[#0F1B2E] ${p.esDelEquipo ? 'font-bold' : ''}`}
                numberOfLines={1}
              >
                {p.away_team_name}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Sancion({ sancion, t }: { sancion: SancionDeGrupo; t: T }) {
  const tipo =
    sancion.person_kind === 'entrenador' || sancion.person_kind === 'delegado'
      ? sancion.person_kind
      : 'jugador';
  const detalle = [
    t(`competicion.person_kind.${tipo}`),
    sancion.sanctioned_on ? fechaDeGrupo(t, sancion.sanctioned_on) : null,
    sancion.reason,
  ]
    .filter((x): x is string => !!x)
    .join(' · ');
  return (
    <View className="border-b border-zinc-100 py-2">
      <View className="flex-row items-baseline justify-between gap-2">
        <Text className="flex-1 text-sm font-medium text-[#0F1B2E]">{sancion.person_name}</Text>
        {sancion.matches_banned !== null && (
          <Text className="text-sm text-[#0F1B2E]">
            {t('competicion.team.matches_banned', { n: sancion.matches_banned })}
          </Text>
        )}
      </View>
      <Text className="text-xs text-zinc-500">{detalle}</Text>
    </View>
  );
}

const COLOR_SIGNO: Record<Signo, string> = { G: '#059669', E: '#F59E0B', P: '#DC2626' };

function SignoResultado({ signo }: { signo: Signo }) {
  const t = useTranslations('');
  return (
    <View
      accessibilityLabel={t(`competicion.signo.${signo}.label`)}
      style={{ backgroundColor: COLOR_SIGNO[signo], width: 22, height: 22, borderRadius: 6 }}
      className="items-center justify-center"
    >
      <Text className="text-xs font-bold text-white">{t(`competicion.signo.${signo}.short`)}</Text>
    </View>
  );
}

function ErrorDeLectura({ fromCache }: { fromCache: boolean }) {
  const t = useTranslations('');
  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      <EmptyState message={t('competicion.error')} />
    </View>
  );
}
