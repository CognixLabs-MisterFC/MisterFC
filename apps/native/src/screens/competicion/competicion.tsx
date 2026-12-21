import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  calendarioDelEquipo,
  clubScopedCacheKey,
  filtrarSanciones,
  jornadaInicial,
  opcionesDeSanciones,
  PESTANAS_DE_COMPETICION,
  pestanaDeCompeticion,
  teamScopedCacheKey,
  type FilaDelIndice,
  type FiltroDeSanciones,
  type JornadaVista,
  type PartidoDelCalendario,
  type PestanaDeCompeticion,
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
 * la pantalla de un equipo en cuatro pestañas (decisión de Jose, 20-12-2026):
 * clasificación con su fila resaltada, calendario del equipo, resultados del grupo con
 * selector de jornada y sanciones con sus filtros. Todo lo calcula core; aquí solo se
 * pinta y se elige.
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

/** `tab` (?tab de la ruta): la pestaña con la que abre; la usa el aviso de sanción. */
export function CompeticionEquipoScreen({
  teamId,
  tab,
}: {
  teamId: string | null;
  tab?: string | null;
}) {
  return <Equipo clubId={useClubActivo()} teamId={teamId} tab={tab ?? null} />;
}

export function CompeticionEquipoSeguidorScreen({ teamId }: { teamId: string | null }) {
  return <Equipo clubId={useClubDelSeguido()} teamId={teamId} />;
}

function Equipo({
  clubId,
  teamId: teamIdCrudo,
  tab = null,
}: {
  clubId: string | null;
  teamId: string | null;
  tab?: string | null;
}) {
  const t = useTranslations('');
  const { theme } = useApp();
  const accent = theme?.color ?? BRAND.navy;
  // Abre en la pestaña que pide la ruta (el aviso de sanción pide Sanciones) o en
  // Clasificación; la pestaña no se guarda entre visitas.
  const [pestana, setPestana] = useState<PestanaDeCompeticion>(() => pestanaDeCompeticion(tab));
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
  const conDatos = vista.estado === 'con_datos';

  return (
    <View className="flex-1 bg-white">
      <OfflineBanner show={fromCache} />
      {/* La barra de pestañas (hijo 1) se queda arriba al hacer scroll. */}
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        stickyHeaderIndices={conDatos ? [1] : undefined}
      >
        <ScreenTitle>{vista.equipo.nombre}</ScreenTitle>
        {!conDatos ? (
          <Text className="px-4 text-sm text-zinc-500">
            {vista.estado === 'sin_datos'
              ? t('competicion.team.no_data')
              : t('competicion.team.not_linked')}
          </Text>
        ) : (
          <BarraDePestanas actual={pestana} onCambiar={setPestana} accent={accent} t={t} />
        )}
        {conDatos && (
          <View className="px-4 pt-3">
            {pestana === 'clasificacion' && <Clasificacion vista={vista} t={t} />}
            {pestana === 'calendario' && <Calendario vista={vista} t={t} />}
            {pestana === 'resultados' && <Resultados vista={vista} accent={accent} t={t} />}
            {pestana === 'sanciones' && <Sanciones vista={vista} accent={accent} t={t} />}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function BarraDePestanas({
  actual,
  onCambiar,
  accent,
  t,
}: {
  actual: PestanaDeCompeticion;
  onCambiar: (p: PestanaDeCompeticion) => void;
  accent: string;
  t: T;
}) {
  return (
    <View className="bg-white py-2">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {PESTANAS_DE_COMPETICION.map((p) => (
          <Chip
            key={p}
            label={t(`competicion.tabs.${p}`)}
            active={p === actual}
            accent={accent}
            onPress={() => onCambiar(p)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

/** Una opción redonda (pestaña o jornada): rellena con el color del club si está activa. */
function Chip({
  label,
  active,
  accent,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  active: boolean;
  accent: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={accessibilityLabel}
      className="items-center justify-center rounded-full border px-4 py-1.5 active:opacity-80"
      style={{
        minWidth: 36,
        borderColor: active ? accent : '#E4E4E7',
        backgroundColor: active ? `${accent}14` : '#FFFFFF',
      }}
    >
      <Text className="text-sm font-medium" style={{ color: active ? accent : '#71717a' }}>
        {label}
      </Text>
    </Pressable>
  );
}

// ── Calendario ─────────────────────────────────────────────────────────────────

function Calendario({ vista, t }: { vista: VistaDelEquipo; t: T }) {
  const codigo = vista.equipo.codigo;
  const partidos = codigo
    ? calendarioDelEquipo(
        vista.jornadas.flatMap((j) => j.partidos),
        codigo,
      )
    : [];
  if (partidos.length === 0) {
    return <Text className="text-sm text-zinc-500">{t('competicion.team.no_team_matches')}</Text>;
  }
  return (
    <View>
      {partidos.map((p) => (
        <PartidoDelEquipo key={p.acta} partido={p} t={t} />
      ))}
    </View>
  );
}

function PartidoDelEquipo({ partido, t }: { partido: PartidoDelCalendario; t: T }) {
  return (
    <View className="flex-row items-center gap-3 border-b border-zinc-100 py-2">
      <View style={{ width: 56 }}>
        <Text className="text-xs font-semibold text-zinc-500">
          {t('competicion.team.round_short', { n: partido.jornada })}
        </Text>
        <Text className="text-xs text-zinc-500">
          {partido.fecha ? fechaDeGrupo(t, partido.fecha) : '—'}
        </Text>
      </View>
      <View className="flex-1">
        <Text className="text-sm text-[#0F1B2E]" numberOfLines={1}>
          {partido.rival}
        </Text>
        <Text className="text-xs text-zinc-500">
          {partido.enCasa ? t('competicion.team.home') : t('competicion.team.away')}
        </Text>
      </View>
      {partido.resultado ? (
        <View className="flex-row items-center gap-2">
          <Text className="text-sm font-semibold text-[#0F1B2E]">
            {partido.resultado.golesAFavor}-{partido.resultado.golesEnContra}
          </Text>
          <SignoResultado signo={partido.resultado.signo} />
        </View>
      ) : (
        <Text className="text-xs text-zinc-500">
          {partido.estado === 'aplazado' || partido.estado === 'suspendido'
            ? t(`competicion.status.${partido.estado}`)
            : partido.hora
              ? partido.hora.slice(0, 5)
              : t('competicion.status.pendiente')}
        </Text>
      )}
    </View>
  );
}

// ── Resultados ─────────────────────────────────────────────────────────────────

/**
 * Una jornada a la vista, con flechas y la tira de números para saltar sin scroll.
 * Abre en la jornada más reciente jugada (`jornadaInicial`, de core).
 */
function Resultados({ vista, accent, t }: { vista: VistaDelEquipo; accent: string; t: T }) {
  const [actual, setActual] = useState<number | null>(() => jornadaInicial(vista.jornadas));
  const indice = vista.jornadas.findIndex((j) => j.jornada === actual);
  const jornada = vista.jornadas[indice];
  if (!jornada) {
    return <Text className="text-sm text-zinc-500">{t('competicion.team.no_matches')}</Text>;
  }
  const anterior = vista.jornadas[indice - 1];
  const siguiente = vista.jornadas[indice + 1];
  return (
    <View style={{ gap: 12 }}>
      <View className="flex-row items-center justify-between">
        <Flecha
          texto="‹"
          etiqueta={t('competicion.team.previous_round')}
          onPress={anterior ? () => setActual(anterior.jornada) : undefined}
        />
        <Text className="text-base font-semibold text-[#0F1B2E]">
          {t('competicion.team.round', { n: jornada.jornada })}
        </Text>
        <Flecha
          texto="›"
          etiqueta={t('competicion.team.next_round')}
          onPress={siguiente ? () => setActual(siguiente.jornada) : undefined}
        />
      </View>
      <View className="flex-row flex-wrap justify-center" style={{ gap: 6 }}>
        {vista.jornadas.map((j) => (
          <Chip
            key={j.jornada}
            label={String(j.jornada)}
            active={j.jornada === jornada.jornada}
            accent={accent}
            onPress={() => setActual(j.jornada)}
            accessibilityLabel={t('competicion.team.round', { n: j.jornada })}
          />
        ))}
      </View>
      <Jornada jornada={jornada} t={t} />
    </View>
  );
}

function Flecha({
  texto,
  etiqueta,
  onPress,
}: {
  texto: string;
  etiqueta: string;
  /** Sin onPress, la flecha está desactivada (primera o última jornada). */
  onPress: (() => void) | undefined;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: !onPress }}
      className="h-10 w-10 items-center justify-center rounded-full border border-zinc-200 active:opacity-70"
      style={{ opacity: onPress ? 1 : 0.35 }}
    >
      <Text className="text-xl text-[#0F1B2E]">{texto}</Text>
    </Pressable>
  );
}

// ── Sanciones ──────────────────────────────────────────────────────────────────

/**
 * La lista con dos filtros: por jornada (solo si alguna sanción la trae; decisión de
 * Jose, 20-12-2026) y por persona, con su tipo al lado. Opciones y filtrado, de core.
 */
function Sanciones({ vista, accent, t }: { vista: VistaDelEquipo; accent: string; t: T }) {
  const [filtro, setFiltro] = useState<FiltroDeSanciones>({ jornada: null, persona: null });
  if (vista.sanciones.length === 0) {
    return <Text className="text-sm text-zinc-500">{t('competicion.team.no_sanctions')}</Text>;
  }
  const opciones = opcionesDeSanciones(vista.sanciones);
  const visibles = filtrarSanciones(vista.sanciones, filtro);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 8 }}>
        {opciones.jornadas.length > 0 && (
          <Desplegable
            titulo={t('competicion.team.filter_round')}
            valor={filtro.jornada === null ? null : String(filtro.jornada)}
            todas={t('competicion.team.all_rounds')}
            opciones={opciones.jornadas.map((j) => ({
              valor: String(j),
              texto: t('competicion.team.round', { n: j }),
            }))}
            onElegir={(v) => setFiltro({ ...filtro, jornada: v === null ? null : Number(v) })}
            accent={accent}
          />
        )}
        <Desplegable
          titulo={t('competicion.team.filter_person')}
          valor={filtro.persona}
          todas={t('competicion.team.all_people')}
          opciones={opciones.personas.map((p) => ({
            valor: p.clave,
            texto: `${p.nombre} · ${t(`competicion.person_kind.${tipoDePersona(p.tipo)}`)}`,
          }))}
          onElegir={(v) => setFiltro({ ...filtro, persona: v })}
          accent={accent}
        />
      </View>
      {visibles.length === 0 ? (
        <Text className="text-sm text-zinc-500">{t('competicion.team.no_sanctions_filtered')}</Text>
      ) : (
        <View>
          {visibles.map((s) => (
            <Sancion key={s.id} sancion={s} t={t} />
          ))}
        </View>
      )}
    </View>
  );
}

/**
 * Un filtro: la fila con lo elegido y, al tocarla, la hoja de abajo con «Todas» y las
 * opciones (como el filtro por equipo del directorio). null = «Todas».
 */
function Desplegable({
  titulo,
  valor,
  todas,
  opciones,
  onElegir,
  accent,
}: {
  titulo: string;
  valor: string | null;
  todas: string;
  opciones: { valor: string; texto: string }[];
  onElegir: (v: string | null) => void;
  accent: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const elegida = opciones.find((o) => o.valor === valor);
  const filas: { valor: string | null; texto: string }[] = [
    { valor: null, texto: todas },
    ...opciones,
  ];
  return (
    <>
      <Pressable
        onPress={() => setAbierto(true)}
        accessibilityRole="button"
        accessibilityLabel={titulo}
        className="flex-row items-center justify-between rounded-2xl border border-zinc-200 px-3 py-2 active:opacity-70"
      >
        <Text className="flex-1 text-sm text-[#0F1B2E]" numberOfLines={1}>
          {elegida?.texto ?? todas}
        </Text>
        <Text className="text-xs text-zinc-400">{titulo}</Text>
      </Pressable>
      <Modal
        visible={abierto}
        transparent
        animationType="fade"
        onRequestClose={() => setAbierto(false)}
      >
        <Pressable className="flex-1 justify-end bg-black/40" onPress={() => setAbierto(false)}>
          <View className="rounded-t-3xl bg-white p-4 pb-8" style={{ maxHeight: '70%' }}>
            <Text className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-400">
              {titulo}
            </Text>
            <ScrollView>
              {filas.map((o) => {
                const activa = o.valor === valor;
                return (
                  <Pressable
                    key={o.valor ?? ''}
                    onPress={() => {
                      setAbierto(false);
                      onElegir(o.valor);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activa }}
                    className="flex-row items-center justify-between rounded-xl px-3 py-3 active:bg-zinc-100"
                  >
                    <Text
                      className="flex-1 text-sm text-[#0F1B2E]"
                      style={activa ? { color: accent, fontWeight: '600' } : undefined}
                    >
                      {o.texto}
                    </Text>
                    {activa && <Text style={{ color: accent }}>✓</Text>}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

/** El tipo de persona tal como lo traducen los textos; lo que no se reconoce, jugador. */
function tipoDePersona(kind: string): 'jugador' | 'entrenador' | 'delegado' {
  return kind === 'entrenador' || kind === 'delegado' ? kind : 'jugador';
}

const COLUMNAS = ['played', 'won', 'drawn', 'lost', 'goals_for', 'goals_against'] as const;

function Clasificacion({ vista, t }: { vista: VistaDelEquipo; t: T }) {
  return (
    <View>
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
    </View>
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
  const detalle = [
    t(`competicion.person_kind.${tipoDePersona(sancion.person_kind)}`),
    sancion.round !== null ? t('competicion.team.round', { n: sancion.round }) : null,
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
