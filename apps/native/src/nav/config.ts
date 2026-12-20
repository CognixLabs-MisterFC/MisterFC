import type { NavArea, Role } from '@misterfc/core';

/**
 * O2-2 — Config de NAVEGACIÓN por área (la carcasa). Fuente única de verdad de
 * qué va en la BARRA INFERIOR y qué en el MENÚ HAMBURGUESA de cada rol. Los
 * _layout de cada área y el overlay del menú se construyen desde aquí; así el
 * modelo de producto vive en un solo sitio y no se reinterpreta por pantalla.
 *
 * TODAS las pantallas son placeholders en este PR (solo muestran su nombre).
 */

/**
 * Área de carcasa. Igual que `NavArea` de core (family/staff/direction) MÁS
 * 'spectator', que no es un rol de club y tiene barra propia.
 */
export type ChromeArea = 'family' | 'staff' | 'direction' | 'spectator';

/** Entrada de la BARRA inferior. `name` = fichero de ruta dentro de la carpeta del área. */
export type TabDef = { name: string; labelKey: string; icon: string };
/** Entrada del MENÚ hamburguesa (ruta oculta de la barra, href:null). */
export type MenuDef = { name: string; labelKey: string };

/** Carpeta (segmento de URL) de cada área bajo `app/`. */
export const AREA_SEGMENT: Record<ChromeArea, string> = {
  family: 'family',
  staff: 'staff',
  direction: 'direction',
  spectator: 'spectator',
};

/**
 * RUTAS PÚBLICAS — las alcanzables SIN sesión. Lista cerrada y en un solo sitio.
 *
 * `SessionGuard` expulsa al login cualquier ruta que no esté aquí cuando no hay
 * sesión. Durante mucho tiempo la condición fue un `segments[0] === 'login'`
 * suelto dentro del guard, y era correcta solo por accidente: `/login` era la
 * ÚNICA ruta sin sesión que existía. En cuanto F14J-5A añadió el selector de
 * club, esa comparación empezó a expulsarlo — el login redirigía al selector, el
 * guard devolvía al login, y la app se quedaba en BLANCO sin lanzar ni una
 * excepción (por eso no llegó nada a Sentry, y por eso ningún job de CI lo vio:
 * ninguno ejecuta una navegación).
 *
 * ⚠️ SI AÑADES UNA PANTALLA QUE SE VEA SIN SESIÓN, SU SEGMENTO VA AQUÍ.
 * No hay otro sitio que tocar, y si se olvida el síntoma es una pantalla en
 * blanco, no un error.
 *
 * Son SEGMENTOS de primer nivel (`segments[0]` de expo-router), no rutas
 * completas: `/seleccionar-club` y un hipotético `/seleccionar-club/loquesea`
 * cuentan igual.
 */
export const PUBLIC_ROUTE_SEGMENTS: readonly string[] = [
  // El formulario de acceso, con o sin club resuelto.
  'login',
  // F14J-5A — elegir club antes de identificarse.
  'seleccionar-club',
  // BC-5 — "tu cuenta ha sido eliminada". Se llega con la sesión YA cerrada (la cuenta
  // está anonimizada y baneada), así que sin esto el guard la rebotaría al login y el
  // usuario no vería nunca la confirmación de que su borrado terminó.
  'cuenta-eliminada',
  // R-3 — aceptar la invitación de cuenta propia del menor. Se llega por el enlace del
  // correo y NO hay sesión: es justo la pantalla que la crea. El token es la credencial.
  'invite',
];

/**
 * ¿Esta ruta se puede ver sin sesión?
 *
 * La raíz (`/`, con `segments` vacío) NO es pública, y es deliberado: ahí vive el
 * gatekeeper, que ya redirige al login por su cuenta. Dejarla pasar no cambiaría
 * el destino y taparía el caso de un `segments` vacío inesperado.
 */
export function isPublicRoute(segments: readonly string[]): boolean {
  const first = segments[0];
  return first !== undefined && PUBLIC_ROUTE_SEGMENTS.includes(first);
}

/**
 * SU-4 — RUTAS EXENTAS DEL MURO DE PAGO: las alcanzables con sesión pero SIN
 * suscripción. Lista cerrada y en un solo sitio, por el mismo motivo que
 * `PUBLIC_ROUTE_SEGMENTS`: si la condición vive dentro del guard, el día que se añada
 * una pantalla el síntoma es un BUCLE de navegación —pantalla en blanco, sin excepción,
 * sin Sentry y sin CI en rojo.
 *
 * Son pocas a propósito. Decisión 3 de Jose: sin suscripción no se ve nada. Lo que
 * queda fuera del muro no es producto:
 *  · `suscripcion` — el muro mismo. Sin esto, redirigirse a sí mismo es el bucle.
 *  · `cuenta-eliminada` — la confirmación terminal del borrado (ya sin sesión, pero el
 *    orden de los guards no está garantizado y no vale jugársela).
 *  · `login` / `seleccionar-club` — públicas; el muro nunca debe empujar hacia atrás a
 *    quien está entrando.
 *
 * OJO con lo que NO está aquí: `perfil`. Borrar la cuenta tiene que seguir siendo
 * alcanzable (Apple 5.1.1 v, toda la serie BC), y la solución NO es exentar `perfil`
 * —eso abriría media app de familia— sino que la tarjeta de borrado vive DENTRO de la
 * pantalla del muro.
 */
export const SUBSCRIPTION_EXEMPT_SEGMENTS: readonly string[] = [
  'suscripcion',
  'cuenta-eliminada',
  'login',
  'seleccionar-club',
  // R-3 — misma razón que `login`: el muro no debe empujar hacia atrás a quien está
  // entrando. Y aquí además no hay sesión todavía, así que no hay suscripción que mirar.
  'invite',
];

/** ¿Esta ruta se puede ver sin suscripción? */
export function isSubscriptionExemptRoute(segments: readonly string[]): boolean {
  const first = segments[0];
  // La raíz (`segments` vacío) está exenta: ahí vive el gatekeeper, que ya pinta el
  // muro por su cuenta. Redirigirla sería pelearse con él.
  if (first === undefined) return true;
  return SUBSCRIPTION_EXEMPT_SEGMENTS.includes(first);
}

/** Barras inferiores — literal y en orden (ver ADR-0020, Decisión 7). */
export const AREA_TABS: Record<ChromeArea, TabDef[]> = {
  // Jugador / familia (4)
  family: [
    { name: 'index', labelKey: 'nav.inicio', icon: '🏠' },
    { name: 'calendario', labelKey: 'nav.calendario', icon: '📅' },
    { name: 'directos', labelKey: 'nav.directos', icon: '🔴' },
    { name: 'mensajes', labelKey: 'nav.mensajes', icon: '💬' },
  ],
  // Cuerpo técnico (5) — principal ≡ ayudante ≡ delegado ≡ coordinador (misma barra)
  staff: [
    { name: 'index', labelKey: 'nav.inicio', icon: '🏠' },
    { name: 'equipo', labelKey: 'nav.equipo', icon: '👥' },
    { name: 'calendario', labelKey: 'nav.calendario', icon: '📅' },
    { name: 'directos', labelKey: 'nav.directos', icon: '🔴' },
    { name: 'mensajes', labelKey: 'nav.mensajes', icon: '💬' },
  ],
  // Dirección (5) — admin_club · director. 18-F3c: `calendario` entra en la barra
  // (Inicio · Equipos · Calendario · Directos · Mensajes). La entrada del menú se
  // queda y lleva AL MISMO destino (el lanzador). Staff ya corre 5 pestañas con
  // "Calendario" → mismas anchuras, cabe.
  direction: [
    { name: 'index', labelKey: 'nav.inicio', icon: '🏠' },
    { name: 'equipos', labelKey: 'nav.equipos', icon: '🛡️' },
    { name: 'calendario', labelKey: 'nav.calendario', icon: '📅' },
    { name: 'directos', labelKey: 'nav.directos', icon: '🔴' },
    { name: 'mensajes', labelKey: 'nav.mensajes', icon: '💬' },
  ],
  // Seguidor (4) — carcasa propia
  spectator: [
    { name: 'index', labelKey: 'nav.agenda', icon: '📅' },
    { name: 'directos', labelKey: 'nav.directos', icon: '🔴' },
    { name: 'estadisticas', labelKey: 'nav.estadisticas', icon: '📊' },
    { name: 'perfil', labelKey: 'nav.perfil', icon: '👤' },
  ],
};

/**
 * CONMUTADOR DE ÁREA — la pestaña que cambia de carcasa. UN solo botón, siempre el
 * último de la barra, que ROTA por las áreas que el usuario tiene: dirección →
 * míster → familia → dirección. El anillo (quién tiene qué y qué viene después) lo
 * decide `nextAreaInSwitch` de core, la misma regla que usa el guard que deja entrar;
 * aquí solo vive su ASPECTO.
 *
 * NO es una pantalla: el press se intercepta en `navigator.tsx` con `router.replace`
 * (sin apilar áreas). El fichero de ruta existe porque expo-router exige uno por ruta
 * declarada, y se llama igual en las tres áreas —`rol.tsx`— porque su destino ya no es
 * fijo: el mismo botón de dirección lleva a míster o a familia según el usuario. Un
 * fichero llamado `mister.tsx` que a veces dice "Familia" sería una trampa para quien
 * lo lea dentro de seis meses.
 *
 * La VISIBILIDAD la decide `navigator.tsx` en runtime; cuando no toca mostrarla, se
 * declara igualmente con `href:null` — una `Tabs.Screen` sin declarar saldría como
 * pestaña de más en la barra de todo el mundo, sin error que lo avise.
 */
export const SWITCH_TAB_NAME = 'rol';

/**
 * Rótulo e icono del conmutador, por área de DESTINO: el botón dice a dónde lleva,
 * no dónde estás. Por eso es un Record por destino y no por origen — desde staff, el
 * mismo botón es "Club" o "Familia" según lo que venga después en el anillo.
 */
export const AREA_SWITCH_LOOK: Record<NavArea, { labelKey: string; icon: string }> = {
  direction: { labelKey: 'nav.club', icon: '🛡️' },
  staff: { labelKey: 'nav.mister', icon: '🎽' },
  family: { labelKey: 'nav.familia', icon: '👪' },
};

/**
 * ¿Esta área lleva pestaña conmutador —y por tanto fichero `rol.tsx`—?
 *
 * Todas menos la del seguidor, que no rota: no tiene otra carcasa a la que ir. Y como
 * no la lleva, tampoco tiene el fichero; declararla ahí sería una pestaña fantasma.
 */
export function hasSwitchTab(area: ChromeArea): boolean {
  return area !== 'spectator';
}

// Orden EXACTO pedido por Jose (O2 QA). `nav.partidos` es el rótulo PROPIO de
// familia (la pantalla `convocatorias`: lista de partidos con convocatoria,
// disponibilidad y alineación); NO se toca `nav.convocatorias` del staff.
// `playbook`/`entrenamientos.title` reusan claves del catálogo compartido de la
// web. Asistencia salió del menú: su contenido vive dentro de Entrenamientos.
const FAMILY_MENU: MenuDef[] = [
  { name: 'mi-equipo', labelKey: 'nav.mi_equipo' },
  { name: 'convocatorias', labelKey: 'nav.partidos' },
  { name: 'entrenamientos', labelKey: 'entrenamientos.title' },
  { name: 'jugadas', labelKey: 'playbook.title' },
  { name: 'mi-ficha', labelKey: 'nav.mi_ficha' },
  { name: 'mi-informe', labelKey: 'nav.mi_informe' },
  // Bloque de informes — asistencia y minutos del hijo activo viven aquí: en la web
  // no la ve nadie con el corte de familias encendido (decisión de Jose, 10-12-2026).
  { name: 'asistencia-minutos', labelKey: 'nav.asistencia_minutos' },
  // 19-12-2026 — «Competición» (decisión de Jose): clasificación, resultados y sanciones
  // de los grupos de la FFCV. Todos los roles; el detalle es `competicion-equipo`.
  { name: 'competicion', labelKey: 'nav.competicion' },
  { name: 'anuncios', labelKey: 'nav.anuncios' },
  { name: 'novedades', labelKey: 'nav.novedades' },
  { name: 'gestion', labelKey: 'nav.gestion' },
  { name: 'perfil', labelKey: 'nav.perfil' },
  { name: 'seguidores', labelKey: 'nav.seguidores' },
];

/**
 * O2-5 B2 — Rutas OCULTAS de family: existen como fichero (deben declararse
 * href:null para no salir en la barra) pero NO se listan en el menú (se alcanzan
 * por navegación con parámetros). `directo` = detalle de un directo (?eventId).
 */
const FAMILY_HIDDEN: MenuDef[] = [
  { name: 'directo', labelKey: 'nav.directo' },
  // O2-5 D1 — subpantallas de Mi equipo (alcanzadas por navegación con teamId).
  { name: 'plantilla', labelKey: 'nav.mi_equipo' },
  { name: 'cuerpo-tecnico', labelKey: 'nav.cuerpo_tecnico' },
  // O2 — detalle de una sesión (sessionId): reutilizado por Entrenamientos.
  { name: 'sesion', labelKey: 'nav.mi_equipo' },
  // O2 — detalle de un entrenamiento SIN sesión (datos por navegación).
  { name: 'entrenamiento', labelKey: 'entrenamientos.title' },
  // O2-5 D2 — visor animado de una jugada (la LISTA `jugadas` es entrada de menú).
  { name: 'jugada', labelKey: 'nav.mi_equipo' },
  // O2-5 E1 — detalle de convocatoria (?eventId) y stats del partido (?eventId).
  { name: 'convocatoria', labelKey: 'nav.convocatorias' },
  { name: 'estadisticas', labelKey: 'nav.estadisticas' },
  // O2-5 E2a — hilo 1:1 (?conversationId) y de equipo (?teamConversationId).
  { name: 'mensaje', labelKey: 'nav.mensajes' },
  { name: 'mensaje-equipo', labelKey: 'nav.mensajes' },
  // La familia elige destinatario. OCULTA como las demás: se llega desde el botón de
  // la bandeja, no del menú. Si no estuviera aquí, expo-router la declararía sin
  // `href:null` y saldría como PESTAÑA de la barra — una quinta pestaña que nadie
  // pidió, y sin error que lo avise.
  { name: 'mensaje-nuevo', labelKey: 'nav.mensajes' },
  // Competición — la pantalla de un equipo (?teamId), desde el índice. href:null.
  { name: 'competicion-equipo', labelKey: 'nav.competicion' },
];

const STAFF_MENU_BASE: MenuDef[] = [
  { name: 'mis-equipos', labelKey: 'nav.mis_equipos' },
  { name: 'convocatorias', labelKey: 'nav.convocatorias' },
  { name: 'alineacion', labelKey: 'nav.alineacion' },
  { name: 'directo', labelKey: 'nav.directo' },
  { name: 'post-partido', labelKey: 'nav.post_partido' },
  { name: 'asistencia', labelKey: 'nav.asistencia' },
  { name: 'estadisticas-equipo', labelKey: 'nav.estadisticas_equipo' },
  // Índice de informes (punto 11, 18-12-2026): asistencia y minutos de los equipos que
  // ve, como en la web, y la campaña de desarrollo (`informes-desarrollo`).
  { name: 'informes', labelKey: 'nav.informes' },
  // 19-12-2026 — «Competición» (decisión de Jose): clasificación, resultados y sanciones
  // de los grupos de la FFCV. Todos los roles; el detalle es `competicion-equipo`.
  { name: 'competicion', labelKey: 'nav.competicion' },
  { name: 'cuerpo-tecnico-ligero', labelKey: 'nav.cuerpo_tecnico_ligero' },
  { name: 'anuncios', labelKey: 'nav.anuncios' },
  { name: 'novedades', labelKey: 'nav.novedades' },
  { name: 'perfil', labelKey: 'nav.perfil' },
];

/** Extra SOLO del coordinador (por encima del menú de cuerpo técnico). */
const STAFF_MENU_COORD_EXTRA: MenuDef[] = [
  { name: 'cuerpo-tecnico-direccion', labelKey: 'nav.cuerpo_tecnico_direccion' },
  { name: 'jugadores-consulta', labelKey: 'nav.jugadores_consulta' },
];

/**
 * O2-7a — Rutas OCULTAS de staff: existen como fichero pero NO se listan en el menú
 * (se alcanzan por navegación con parámetros). Deben declararse `href:null` o
 * saldrían como pestaña de la barra. `asistencia-sesion` = marcado de una sesión
 * (?eventId), alcanzado desde la lista de asistencia.
 */
const STAFF_HIDDEN: MenuDef[] = [
  { name: 'asistencia-sesion', labelKey: 'nav.asistencia' },
  // G1 — editor de sesión de entrenamiento (?sessionId), alcanzado desde el detalle
  // del entrenamiento (asistencia-sesion). href:null → no sale en la barra.
  { name: 'sesion-editar', labelKey: 'sesiones.edit_title' },
  // O2 Bloque H — "Entrenamiento de hoy" salió del menú lateral al inicio (tarjeta
  // de la rejilla). Sigue existiendo como fichero de ruta → href:null para no salir
  // como pestaña de la barra; se alcanza desde la tarjeta del inicio.
  { name: 'sesion-del-dia', labelKey: 'nav.sesion_del_dia' },
  // O2-7b-1 — detalle de convocatoria (?eventId), alcanzado desde la lista.
  { name: 'convocatoria', labelKey: 'nav.convocatorias' },
  // Carga manual del acta (?eventId): meter el partido entero de corrido al acabar.
  // Se alcanza desde el directo cuando el partido NO está en juego; href:null para
  // que no salga como pestaña.
  { name: 'carga-acta', labelKey: 'nav.directo' },
  // O2-10b-1a — hilo 1:1 (?conversationId), de equipo (?teamConversationId) y
  // "nueva conversación" (el staff SÍ inicia). Alcanzados por navegación.
  { name: 'mensaje', labelKey: 'nav.mensajes' },
  { name: 'mensaje-equipo', labelKey: 'nav.mensajes' },
  { name: 'mensaje-nuevo', labelKey: 'nav.mensajes' },
  // O2-12 — hilo 1:1 privado entre staff (?conversationId), alcanzado desde la bandeja
  // (filtro CLUB) o el selector "nuevo → Club".
  { name: 'mensaje-staff', labelKey: 'nav.mensajes' },
  // 19-C — Estado de los informes de la campaña por equipo (SUS equipos). Dispatcher:
  // 0 equipos / 1 directo / varios con picker; si no hay campaña lanzada, lo dice.
  // Era la entrada «Informes» del menú; ahora se llega desde su índice.
  { name: 'informes-desarrollo', labelKey: 'nav.informes' },
  // 19-C — 2º nivel de Informes: jugadores del equipo con su estado (?teamId&period).
  // Alcanzado desde el picker del dispatcher cuando el entrenador tiene >1 equipo.
  { name: 'informes-jugadores', labelKey: 'nav.informes' },
  // Índice de informes — equipos con asistencia o minutos (?kind) → su cuadrícula.
  { name: 'informes-equipos', labelKey: 'nav.informes' },
  // O2-16 — Listas de entrenos PENDIENTES del entrenador (sin pasar lista / sin
  // sesión). Se alcanzan desde las tarjetas de tarea del inicio; href:null.
  { name: 'entrenos-sin-lista', labelKey: 'nav.asistencia' },
  { name: 'entrenos-sin-sesion', labelKey: 'nav.sesion_del_dia' },
  // Ficha de un jugador (?playerId&name), alcanzada tocando un nombre en la
  // plantilla del equipo o en la lista del coordinador. La MISMA pantalla que
  // monta dirección; aquí hace falta su propio fichero de ruta porque un
  // entrenador no puede entrar en el área de dirección. href:null o saldría como
  // una pestaña más de la barra.
  { name: 'jugador', labelKey: 'nav.jugadores' },
  // Bloque de informes — asistencia o minutos de un equipo (?teamId&kind), desde la
  // ficha del equipo. href:null o saldría como pestaña.
  { name: 'cuadricula', labelKey: 'nav.equipos' },
  // Punto 1 — «Nuevo evento» (un evento suelto de un equipo), desde el Calendario.
  { name: 'evento-nuevo', labelKey: 'nav.calendario' },
  // Competición — la pantalla de un equipo (?teamId), desde el índice. href:null.
  { name: 'competicion-equipo', labelKey: 'nav.competicion' },
];

const DIRECTION_MENU: MenuDef[] = [
  { name: 'inicio-direccion', labelKey: 'nav.inicio_direccion' },
  { name: 'dashboard', labelKey: 'nav.dashboard' },
  { name: 'calendario', labelKey: 'nav.calendario' },
  { name: 'jugadores', labelKey: 'nav.jugadores' },
  { name: 'cuerpo-tecnico', labelKey: 'nav.cuerpo_tecnico' },
  { name: 'supresiones', labelKey: 'nav.supresiones' },
  // Índice de informes (punto 11, 18-12-2026): asistencia y minutos de todos los
  // equipos, como en la web, y el progreso de la campaña de desarrollo.
  { name: 'informes', labelKey: 'nav.informes' },
  // 19-12-2026 — «Competición» (decisión de Jose): clasificación, resultados y sanciones
  // de los grupos de la FFCV. Todos los roles; el detalle es `competicion-equipo`.
  { name: 'competicion', labelKey: 'nav.competicion' },
  { name: 'anuncios', labelKey: 'nav.anuncios' },
  { name: 'novedades', labelKey: 'nav.novedades' },
  { name: 'perfil', labelKey: 'nav.perfil' },
];

/**
 * O2-11a-1 — Rutas OCULTAS de dirección: existen como fichero (deben declararse
 * href:null para no salir en la barra) pero NO se listan en el menú (se alcanzan por
 * navegación con parámetros). Reuso de mensajería del staff con basePath /direction.
 */
const DIRECTION_HIDDEN: MenuDef[] = [
  { name: 'mensaje', labelKey: 'nav.mensajes' },
  { name: 'mensaje-equipo', labelKey: 'nav.mensajes' },
  { name: 'mensaje-nuevo', labelKey: 'nav.mensajes' },
  // O2-12 — hilo 1:1 privado entre staff en dirección (dirección también es staff).
  { name: 'mensaje-staff', labelKey: 'nav.mensajes' },
  // Punto 1 — «Nuevo evento» (un evento suelto de un equipo), desde Próximos eventos.
  { name: 'evento-nuevo', labelKey: 'nav.calendario' },
  // O2-11a-2 — fichas club-wide (alcanzadas por navegación con parámetros).
  { name: 'jugador', labelKey: 'nav.jugadores' },
  { name: 'coach', labelKey: 'nav.cuerpo_tecnico' },
  // D1a — detalle de un directo (?eventId), alcanzado desde la card del listado.
  { name: 'directo', labelKey: 'nav.directo' },
  // D1b-1 — detalle de un equipo (?teamId) + sus 3 secciones read-only, alcanzadas
  // desde la lista de Equipos (href:null: no salen en la barra).
  { name: 'equipo', labelKey: 'nav.equipos' },
  { name: 'equipo-plantilla', labelKey: 'nav.equipos' },
  { name: 'equipo-cuerpo-tecnico', labelKey: 'nav.equipos' },
  { name: 'equipo-estadisticas', labelKey: 'nav.equipos' },
  // Bloque de informes — asistencia o minutos del equipo (?teamId&kind).
  { name: 'cuadricula', labelKey: 'nav.equipos' },
  // Índice de informes — equipos con asistencia o minutos (?kind) → su cuadrícula.
  { name: 'informes-equipos', labelKey: 'nav.informes' },
  // D1b-2 — convocatorias del equipo (?teamId) + detalle read-only (?eventId).
  { name: 'convocatorias', labelKey: 'nav.equipos' },
  { name: 'convocatoria', labelKey: 'nav.equipos' },
  // D1b-3 — entrenamientos del equipo (?teamId) + visor de sesión (?sessionId) +
  // detalle de entrenamiento sin sesión (params).
  { name: 'entrenamientos', labelKey: 'nav.equipos' },
  { name: 'sesion', labelKey: 'nav.equipos' },
  { name: 'entrenamiento', labelKey: 'nav.equipos' },
  // D1b-4 — calendario del equipo (?teamId), agenda read-only. NO es `calendario`
  // (esa es la pantalla de FESTIVOS del menú de dirección).
  { name: 'equipo-calendario', labelKey: 'nav.equipos' },
  // D2-1 — colas de eventos pendientes del inicio (club-wide, alcanzadas desde las
  // tarjetas del inicio de dirección). Solo consulta.
  { name: 'pendientes-sesion', labelKey: 'nav.inicio_direccion' },
  { name: 'pendientes-convocatoria', labelKey: 'nav.inicio_direccion' },
  { name: 'pendientes-asistencia', labelKey: 'nav.inicio_direccion' },
  // D2-2 — listas terminales del inicio (sin detalle): invitaciones + progreso de
  // informes por equipo/campaña. Solo consulta.
  { name: 'pendientes-invitaciones', labelKey: 'nav.inicio_direccion' },
  { name: 'pendientes-informes', labelKey: 'nav.inicio_direccion' },
  // 19-B — 2º nivel de pendientes-informes: jugadores del equipo con su estado (?teamId,
  // ?period). Alcanzado desde una fila de pendientes-informes. Solo consulta.
  { name: 'pendientes-informes-jugadores', labelKey: 'nav.inicio_direccion' },
  // D2-3 — resumen de invitaciones por equipo (nivel 1); destino de la tarjeta del
  // inicio. `pendientes-invitaciones` pasa a ser el nivel 2 (listado del equipo).
  { name: 'invitaciones-equipos', labelKey: 'nav.inicio_direccion' },
  // 18-F3c — lanzadera de calendario: el bar tab `calendario` es una pantalla con 3
  // tarjetas que empujan a estos 3 destinos dedicados (href:null: no salen en la barra,
  // se alcanzan desde el lanzador). Próximos/Temporada son club-wide; festivos monta
  // la DireccionCalendarioScreen intacta.
  { name: 'calendario-proximos', labelKey: 'nav.calendario' },
  { name: 'calendario-temporada', labelKey: 'nav.calendario' },
  { name: 'calendario-festivos', labelKey: 'nav.calendario' },
  // Competición — la pantalla de un equipo (?teamId), desde el índice. href:null.
  { name: 'competicion-equipo', labelKey: 'nav.competicion' },
];

/**
 * Menú ☰ del seguidor. La carcasa ya lo pintaba (con la lista vacía y el cerrar
 * sesión); «Competición» es su primera entrada: la misma pantalla que el resto, sobre
 * el club del jugador que sigue (19-12-2026). La barra de 4 pestañas no cambia.
 */
const SPECTATOR_MENU: MenuDef[] = [{ name: 'competicion', labelKey: 'nav.competicion' }];

/** Pantallas SOLO-menú por área (sin contar el extra dinámico del coordinador). */
export const AREA_MENU: Record<ChromeArea, MenuDef[]> = {
  family: FAMILY_MENU,
  staff: STAFF_MENU_BASE,
  direction: DIRECTION_MENU,
  spectator: SPECTATOR_MENU,
};

/**
 * Menú efectivo del área para un rol dado. El coordinador (área 'staff') añade
 * sus extras de coordinación; el resto usa el menú base del área.
 */
export function menuForArea(area: ChromeArea, role: Role | null): MenuDef[] {
  if (area === 'staff' && role === 'coordinador') {
    return [...STAFF_MENU_BASE, ...STAFF_MENU_COORD_EXTRA];
  }
  return AREA_MENU[area];
}

/**
 * TODOS los ficheros de pantalla solo-menú del área (incluye los extras del
 * coordinador en 'staff'). El _layout debe declararlos como `href:null`: un
 * fichero de ruta NO declarado aparecería como pestaña de la barra. El overlay,
 * en cambio, usa `menuForArea` (filtra por rol qué se LISTA).
 */
/**
 * O2-6 — Rutas OCULTAS del seguidor: `directo` (detalle de un directo, ?eventId),
 * alcanzado por navegación desde el listado, y `competicion-equipo` (?teamId), desde
 * el índice de Competición. href:null (no salen en la barra ni en el menú).
 */
const SPECTATOR_HIDDEN: MenuDef[] = [
  { name: 'directo', labelKey: 'nav.directo' },
  { name: 'competicion-equipo', labelKey: 'nav.competicion' },
];

export function allMenuFiles(area: ChromeArea): MenuDef[] {
  const files =
    area === 'staff'
      ? [...STAFF_MENU_BASE, ...STAFF_MENU_COORD_EXTRA, ...STAFF_HIDDEN]
      : // family añade sus rutas ocultas (href:null pero no listadas en el menú).
        area === 'family'
        ? [...FAMILY_MENU, ...FAMILY_HIDDEN]
        : area === 'spectator'
          ? [...AREA_MENU.spectator, ...SPECTATOR_HIDDEN]
          : area === 'direction'
            ? [...DIRECTION_MENU, ...DIRECTION_HIDDEN]
            : AREA_MENU[area];
  // 18-F3c — un nombre que YA es pestaña de la barra no debe declararse además como
  // ruta oculta (href:null): expo-router lo declararía dos veces (misma `name`) y
  // rompería. Se filtra. Hoy solo aplica a dirección (`calendario` es barra Y sigue en
  // DIRECTION_MENU para el overlay → mismo destino). En el resto de áreas ningún nombre
  // de menú coincide con uno de barra → no-op. `menuForArea` (overlay) NO se filtra:
  // la entrada de menú de "Calendario" se conserva y navega al lanzador.
  const tabNames = new Set(AREA_TABS[area].map((tab) => tab.name));
  return files.filter((m) => !tabNames.has(m.name));
}

/** Ruta absoluta de una pantalla del área (los grupos son carpetas reales). */
export function hrefFor(area: ChromeArea, name: string): string {
  const seg = AREA_SEGMENT[area];
  return name === 'index' ? `/${seg}` : `/${seg}/${name}`;
}

/**
 * ¿`name` es una pestaña RAÍZ del área (sale en la barra inferior)? Las raíces NO
 * llevan flecha de volver: son el nivel superior de su pestaña. El atrás físico sigue
 * funcionando (retrocede en el historial), pero la flecha solo aparece en pantallas
 * hijas.
 */
export function isRootTab(area: ChromeArea, name: string): boolean {
  return AREA_TABS[area].some((t) => t.name === name);
}

/**
 * Rutas "misma ruta, dos estados por ?teamId": SIN teamId muestran una lista/picker de
 * equipos, CON teamId el detalle de ese equipo. Comparten clave de ruta, así que el
 * historial NO distingue lista↔detalle; por eso el "volver" desde el detalle limpia
 * teamId (vuelve a la lista) en vez de retroceder en el historial. Solo estos 3: el
 * resto de ?teamId son detalle-only con su lista en OTRA ruta (mi-equipo/mis-equipos),
 * donde el back por historial ya lleva a la lista.
 */
const PARAM_SWAP_ROUTES: Record<ChromeArea, readonly string[]> = {
  family: [],
  staff: ['equipo', 'anuncios'],
  direction: ['anuncios'],
  spectator: [],
};

/** ¿`name` hace swap lista↔detalle por ?teamId dentro de la misma ruta (ver arriba)? */
export function isParamSwapRoute(area: ChromeArea, name: string): boolean {
  return PARAM_SWAP_ROUTES[area].includes(name);
}
