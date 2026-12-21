# Known Issues

Cosas detectadas mientras se trabaja en otra cosa. No mezclar en su PR original; abordar
en su propio PR.

> **PODADO EL 2026-10-07.** Tenía 283 líneas y 37 secciones, y la mayoría eran entradas
> ya marcadas `✅ CERRADO` / `✅ RESUELTO` acumuladas desde mayo —el apartado «Resueltas»
> solo, dieciséis—. Peor: **una era falsa**. «F15.8 — pgTAP no se ejecuta en CI» y su
> gemela de la sección «Activas» decían que las suites de `supabase/tests/` solo se
> validan a mano contra el remoto, y el CI tiene un job `pgTAP · RLS (BD efímera)` por PR
> desde F15-B. Un fichero de incidencias que afirma lo contrario de lo que hace el CI
> manda a mirar al sitio equivocado, que es exactamente lo que este fichero existe para
> evitar.
>
> Queda lo que sigue siendo verdad: **tres deudas vivas** y **dos lecciones** que aplican
> a cualquier PR. Lo borrado está en el historial de git (`git log -p` sobre este
> fichero) si alguna vez hace falta.

---

## Deuda viva

### Mover un partido con acta a otro equipo DUPLICA el partido en el repaso siguiente
- **Detectado en**: 2026-10-14, al cerrar el trigger `events_guard_ffcv_code`
  (migración `20261122000000`, el cierre en la base de «la importación federada es solo
  del superadmin»). Lo vio Jose al leer el borde que yo había dejado apuntado como «solo
  de permisos»: no lo es.
- **Qué pasa**: la clave de idempotencia del importador es **`ffcv_match_code` + `team_id`**,
  no el acta sola. `partidosYaPuestos()` lee los partidos ya puestos con
  `.eq('team_id', teamId).not('ffcv_match_code','is',null)` y los indexa por acta
  (`packages/core/src/ffcv/importar.ts`). Si alguien mueve a mano un partido importado al
  equipo B, el repaso del equipo A **no encuentra esa acta en A**, la trata como partido
  nuevo y **la vuelve a crear**. Resultado: el mismo partido federado dos veces, uno en
  cada equipo, y el de A reaparece cada martes.
- **Por qué el trigger nuevo NO lo tapa, y es correcto que no lo tape**: el trigger vigila
  `update of ffcv_match_code`. Mover el partido cambia `team_id`, no el acta: no crea ni
  destruye el vínculo, lo traslada. Ensanchar el trigger a «cualquier campo de un partido
  con acta» se descartó a propósito —las **horas provisionales** de la FFCV las corrigen a
  mano los **entrenadores**, y eso es trabajo legítimo sobre partidos con acta—, así que
  esto es deuda, no un olvido del PR.
- **Y por qué el arreglo NO es estrechar el índice único**: `events_ffcv_match_code_team_uniq`
  es sobre `(ffcv_match_code, team_id)` **a propósito**. En un **derbi entre dos equipos del
  mismo club**, la misma acta genera legítimamente DOS eventos, uno por equipo, y cada uno
  se importa en la pasada de su equipo. El pgTAP lo deja fijado: *«un partido entre dos
  equipos del club debía dar DOS eventos; el único no puede ser solo
  `(ffcv_match_code)`»* (`supabase/tests/eventos_idempotencia_ffcv.sql`, T3). Quien intente
  cerrar esto con un único global rompe los derbis.
- **Candidatos, sin decidir**:
  1. **Impedir el movimiento**: trigger sobre `update of team_id` que rechace cuando
     `ffcv_match_code is not null`. Barato, y NO toca las horas provisionales. Hay que
     contestar primero si mover un partido importado es alguna vez legítimo — hoy no lo
     es, porque el repaso lo recrea de todas formas.
  2. **Que el importador lo detecte**: buscar el acta en los equipos del CLUB, no solo en
     el que se importa, y reportar «este partido está en otro equipo» en vez de crearlo.
     Ojo: el derbi hace que una acta en dos equipos sea legal, así que el acta sola no
     distingue «movido» de «derbi» y hace falta otro discriminante.
  3. **No hacer nada** y vivir con que el duplicado se ve en el calendario. Es visible y
     reparable a mano, pero vuelve cada martes.
- **Referencia**: `packages/core/src/ffcv/importar.ts` (`partidosYaPuestos`),
  índice `events_ffcv_match_code_team_uniq` (`supabase/migrations/20261117000000_eventos_idempotencia_ffcv.sql`),
  trigger `events_guard_ffcv_code` (`supabase/migrations/20261122000000_el_acta_es_del_superadmin.sql`).
  **NO arreglado** (solo anotado).

### `announcements` UPDATE/DELETE — gobernado por rol de CLUB, no contempla al principal del equipo (deuda menor)
- **Detectado en**: 2026-06-27, barrido del fix de edición de sesiones por staff del equipo (PR #236, Opción A).
- **Contexto**: tras alinear sesiones con "staff del equipo ∪ owner ∪ admin", se revisaron otros write-paths de recursos de equipo. En `announcements`, el **INSERT** (`announcements_insert_managers`) **sí** reconoce al principal del equipo vía `team_staff` (rama `EXISTS team_staff … staff_role='entrenador_principal'`), pero **UPDATE/DELETE** (`announcements_update_author_or_manager` / `announcements_delete_author_or_manager`) usan **`user_role_in_club(club_id) IN (admin_club, coordinador, entrenador_principal)`** — es el **rol de CLUB**, no `team_staff`. Efecto: un entrenador con rol de club `entrenador_ayudante` que es **principal de su equipo** puede crear y editar **sus propios** anuncios (rama `author_profile_id = auth.uid()`), pero **no moderar** (editar/borrar) los anuncios de **otros** en su equipo. Bajo impacto.
- **Patrón**: el mismo "owner∪admin/rol-de-club sin contemplar `team_staff`" que se arregló en sesiones (PR #236) y antes en asistencia (#223) / eventos (#224). Aquí queda como **deuda menor** a decidir: ¿el principal/ayudante del equipo debe poder moderar los anuncios de su equipo? Si sí, alinear las policies UPDATE/DELETE con una rama `user_is_staff_of_team(team_id)` (solo para anuncios con `team_id` no nulo; los globales siguen admin/coord).
- **Referencia**: policies `announcements_update_author_or_manager` / `announcements_delete_author_or_manager` (`supabase/migrations/20260605000001_announcements_global_and_team_staff_rls.sql` y posteriores). **NO arreglado** (solo anotado).
- **2026-10-07**: Jose decide que **sí se arregla** — el principal del equipo tiene que
  poder editar y borrar los anuncios de su equipo. Va en su propio PR, con migración y
  pgTAP, inmediatamente después de esta limpieza. Esta entrada se borra al mergearlo.

### Next.js 16 — deprecación de `middleware.ts` a favor de `proxy.ts`
- **Detectado en**: Fase 0 (subfase 0.5). Sigue activo tras F2 (el warning aparece en cada build).
- **Mensaje**: `⚠ The "middleware" file convention is deprecated. Please use "proxy" instead.`
- **Impacto**: solo warning de build, no rompe. La convención cambia de nombre en Next.js 16+; la API es la misma.
- **Plan**: renombrar `apps/web/src/middleware.ts` → `apps/web/src/proxy.ts` cuando next-intl haya actualizado sus docs/ejemplos a la nueva convención, para no divergir innecesariamente.
- **Sigue vivo el 2026-10-07**: `apps/web/src/middleware.ts` existe y el aviso sale en
  cada build. La migración a `proxy.ts` sigue esperando a que next-intl mueva sus
  ejemplos, y el candado de la contraseña vive en ese fichero, así que no es un `git mv`
  a ciegas.

### El CONTACTO de un jugador es club-wide para todo el cuerpo técnico (2026-10-18)

`user_can_access_player_contact` (mig `20261067000000`) deja pasar a los CINCO roles de
staff del club —admin, director, coordinador, principal y ayudante— **sin acotar por
equipo**. O sea: un entrenador ayudante puede sacar el teléfono de la madre de un niño de
otro equipo, y los correos de sus tutores.

No es un agujero abierto a cualquiera —hay que ser staff del club— y **queda auditado**:
la RPC escribe `contact.read` en `audit_log` cuando quien mira no es tutor. Pero es más
ancho que su hermana: `user_can_access_player_medical` sí acota por EQUIPO (staff del
equipo activo del jugador, o del que lo promociona ese día) y además exige
consentimiento.

Se vio al censar la ficha del jugador para la app (2026-10-18). Sube de importancia ahora
que la ficha está **a un toque** desde la plantilla, en vez de escondida en el área de
dirección: más gente la va a abrir.

**Si se acota**, lo que hay que mirar antes es a quién rompe: el coordinador que no está
en `team_staff` de ningún equipo deja de ver cualquier contacto, y el secretario técnico
que llama a una familia de otra categoría también. Es una pieza de base de datos con su
pgTAP, no un cambio de pantalla.

### El repo no pasa `pnpm format:check`
- **Detectado en**: 2026-05-28 (PR de `feat/auth-email-password`). **Medido otra vez el
  2026-10-07: sigue igual y a mayor escala — 884 ficheros** con diferencias de formato.
- **Causa**: no hay `husky`/`lint-staged` ni `format:check` en el CI, así que el formato
  nunca se ha impuesto. El `lint` sí está y pasa: esto es solo Prettier.
- **Impacto**: ninguno en build ni en CI. Muerde a quien corra `pnpm format` en local y se
  encuentre 884 ficheros tocados en su rama.
- **Plan**: si se decide arreglar, un PR `chore` que **solo** corra `pnpm format`, sin
  mezclar con nada — un diff de 884 ficheros encima de código revisable es ilegible — y
  en el mismo PR añadir `format:check` al CI. Mientras no esté en CI, esto se queda así.

### La línea de tiempo de Estadísticas (web) no rotula el autogol NUESTRO
- **Detectado en**: 2026-12-19, al rotular el autogol DEL RIVAL (mig `20261134000000`,
  punto 6 de la ronda de pruebas) en `apps/web/src/components/match/match-timeline.tsx`.
- **Qué pasa**: su `actorText` no conoce el autogol de la mig `20261128000000` (gol
  `side='rival'` con jugador nuestro). Para esa fila cae en la rama del rival, no hay
  dorsal, y el gol sale **sin autor** y sin la marca «En propia». El marcador no se ve
  afectado. Las otras pantallas (acta de familias, editor de la línea de tiempo, lista en
  vivo) sí lo rotulan.
- **Por qué no se arregló ahí**: no estaba pedido; la entrada no lleva `playerId`, así que
  hace falta tocar su lectura (`estadisticas/queries.ts`), no solo la etiqueta.

### El importador de la FFCV (botón de Calendario) mete el DESCANSO como un partido
- **Detectado en**: 2026-12-19, al medir la web del club para la fuente `web_club`.
- **Qué pasa**: la FFCV publica la jornada de descanso como una fila más, con su acta. El
  Benjamín A la tiene en la jornada 3 (acta 26562916), con rival «Descansa», código de
  rival `-1` y sin hora. En octubre esa acta se quedó fuera porque no traía hora, y por eso
  el calendario entero del Benjamín A no entró. Desde la decisión del 13-10 (hora de
  relleno a las 9:00), `mapearPartido` (`packages/core/src/ffcv/calendario.ts`) la acepta, y
  el importador crearía el evento «Descansa - Benjamín A» el 01-11-2026.
- **Medido y limpiado el 19-12-2026**: en producción había TRES, no uno —«Descansa -
  Alevín C» (18-10-2026, acta 26571464), «Descansa - Benjamín A» (01-11-2026, acta 26562916)
  y «Benjamín A - Descansa» (20-02-2027, acta 26563007)—. Ninguno tenía nada colgando (0
  filas en las 20 tablas que apuntan a `events`, y su id no aparecía en ninguna otra tabla
  de `public`). Jose autorizó borrarlos; ensayo con ROLLBACK, COMMIT y verificación en
  frío: los eventos pasaron de 1757 a 1754 y no queda ningún «Descansa».
- **Cerrado el 19-12-2026** con la pantalla de `/platform`: el botón de Calendario sale, y
  el portal lee por las dos fuentes nuevas (`ffcv/fuentes/`), que lo filtran con
  `esDescanso` (probado en `fuentes.test.ts`).

---

## Lecciones que valen para cualquier PR

### Lección — un grep por UNA forma no mide el MECANISMO: `set local role` vs `set_config('role', …)`
- **Detectado en**: 2026-10-14, PR del trigger `events_guard_ffcv_code`.
- **Qué pasó**: antes de escribir un trigger que solo muerde con sesión, había que saber si
  la suite pgTAP que ya existía abría sesión en algún sitio. Se buscó con
  `grep "set local role|reset role"` sobre `supabase/tests/*.sql`, salió **nada** para
  `eventos_idempotencia_ffcv.sql`, y de ahí se afirmó —en el cuerpo del PR y en el commit—
  que esa suite «corre sin sesión y por eso sigue verde». Era falso: ese fichero cambia de
  actor con **`perform set_config('role','authenticated', true)`** dentro de un `DO`, que
  es la otra forma de hacer exactamente lo mismo. El PR salió rojo en pgTAP.
- **La regla**: cuando lo que se busca es un MECANISMO («¿hay sesión en estos tests?»), el
  grep tiene que cubrir sus formas, no la primera que viene a la cabeza. Aquí son al menos
  dos: `set local role` / `set local "request.jwt.claims"` y
  `set_config('role', …)` / `set_config('request.jwt.claims', …)`. Y lo que convierte el
  error en daño no es el grep: es **escribir la conclusión como un hecho** («corre sin
  sesión») en vez de como lo que era («no encuentro sesión por esta vía»).
- **Lo que sí funcionó**: el CI. Los once casos nuevos pasaron a la primera y los dos
  rojos fueron de suites ajenas — que es el reparto que uno quiere.

### Lección F1B — recrear una policy "copia fiel" NO es copia fiel si cambia un helper de privilegio ✅ CERRADO (fix #280)
- **Detectado en**: 2026-07-06, aceptación de invitación de director rota en preview (F1B-3c+d).
- **Qué pasó**: F1B-2 (`20260824000000`) recreó la policy `memberships_insert_bootstrap_or_admin` con el comentario "aceptación de invitación INTACTA (copia fiel)", pero en la rama de aceptación **sustituyó el helper `SECURITY DEFINER public.current_user_email()` por un subquery inline `(select email from auth.users where id = auth.uid())`**. El rol `authenticated` **no tiene SELECT sobre `auth.users`** → al evaluar la policy bajo la sesión del invitado se lanzaba `permission denied for table users`, abortando el INSERT de la membership de **cualquier** invitado no-admin (director, coordinador, entrenador_*, jugador). Roto todo el onboarding por invitación. **Fix #280**: migración aditiva que vuelve a `current_user_email()` (diff de una sola línea).
- **Por qué el pgTAP de F1B-2 no lo cazó**: probaba la **lógica de permisos** (quién puede qué), no el **contexto de ejecución del invitee** (rol `authenticated` + claims). Un subquery a `auth.users` es legal para `postgres`/`service_role` pero no para `authenticated` → solo falla bajo el rol correcto.
- **Reglas (aplican a CUALQUIER recreación de policy):**
  1. **Verificar diff línea a línea** contra la versión vigente al recrear una policy "idéntica"; un `drop/create` que se cree fiel puede no serlo.
  2. **No sustituir helpers de privilegio (`SECURITY DEFINER`) por subqueries directas a `auth.*`** dentro de una policy evaluada como `authenticated`. Usar `public.current_user_email()` / `auth.uid()`, nunca `select … from auth.users`.
  3. **Los tests RLS de auto-inserción deben correr bajo el rol/claims reales del actor** (`set local role authenticated` + `request.jwt.claims`), no como superusuario, para que un acceso ilegal a `auth.*` falle el test. Cubierto ahora por `supabase/tests/rls_f1b_director_role.sql` §5.
- **Referencia**: `supabase/migrations/20260826000000_f1b2_fix_invite_accept_permission_denied.sql`; suite `supabase/tests/rls_f1b_director_role.sql`.

### La BD efímera del CI se cae si un test provoca un 42501 de una función `SECURITY DEFINER` con cláusula `SET` bajo `SET LOCAL ROLE` (2026-09-10)
- **Detectado en**: BC-1 (PR #563), primer paso de la suite pgTAP en CI.
- **Síntoma**: `psql: server closed the connection unexpectedly` y, a partir de ahí, `FATAL: the database system is in recovery mode` en los **60 tests siguientes**. Parece que fallan 61 tests; en realidad falla uno y los demás son daño colateral de que el backend se llevó por delante al servidor.
- **Patrón que lo dispara** (reproducido dos veces, mismo punto, ~0,68 s):
  ```sql
  set local role authenticated;
  begin
    perform public.una_funcion_security_definer_con_set_search_path(...);  -- sin EXECUTE
  exception when insufficient_privilege then ok := true; end;
  ```
- **No reproduce contra producción** (PostgreSQL 17.6 en el pooler): el ensayo completo pasó tres veces. La BD efímera del CI es la imagen `supabase/postgres` que fija `supabase/config.toml` (`major_version = 17`, minor por detrás). Apunta a un fallo de gestión de la pila de GUC al abortar la subtransacción, corregido en un 17.x posterior.
- **Cómo se evita**: no provocar el error. La aserción que de verdad interesa —"este rol no tiene EXECUTE"— se comprueba en el catálogo con `has_function_privilege(rol, 'esquema.func(args)', 'EXECUTE')`, que además es más directa y no depende del runtime. Así quedó el bloque [10] de `supabase/tests/bc1_account_deletion.sql`.
- **Ojo**: capturar `insufficient_privilege` de un **UPDATE** normal (privilegio de columna o RLS) **sí** es seguro; el bloque [9] del mismo test lo hace y pasa. Lo que tumba el backend es la combinación con la función `SECURITY DEFINER` que lleva `SET`.

### Dos pushes se traducen en el idioma de quien ENVÍA, no de quien los recibe (2026-12-21)
- **Detectado en**: el PR del texto del aviso de sanción nueva, buscando cómo traducía la casa un push para otra persona.
- **Dónde**: `notifyPlayPublished` en `apps/web/src/app/[locale]/(authenticated)/equipos/[teamId]/jugadas/actions.ts` y `notifyReportPublished` en `apps/web/src/app/[locale]/(authenticated)/jugadores/[playerId]/informes/actions.ts`. Componen el título y el cuerpo con `getTranslations({ locale })`, donde `locale` es el de la página del ENTRENADOR que comparte la jugada o publica el informe. El `deep_link` también lleva ese locale.
- **Efecto**: una familia con la app en inglés recibe el push de la jugada o del informe en castellano (o en valenciano) si el entrenador usa ese idioma. No salta mientras todos los perfiles estén en `es`.
- **Cómo se arregla**: como el aviso de sanción (`drain-push-queue.ts`, `idiomasDeQuienRecibe`): leer `profiles.locale` de cada destinatario y componer el texto por idioma. No se toca en ese PR para no mezclar.
