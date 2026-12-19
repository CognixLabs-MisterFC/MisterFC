-- ════════════════════════════════════════════════════════════════════════════
-- El AUTOGOL DEL RIVAL: un gol NUESTRO en el marcador, marcado por un jugador del
-- rival (por dorsal).
--
-- QUÉ FALTA HOY. Desde la mig 20261128000000 se apunta el autogol de los nuestros
-- (gol del rival con autor nuestro). El espejo no existe: cuando un defensa del
-- rival la mete en su puerta, el entrenador solo puede apuntarlo como gol de uno de
-- los nuestros —un gol en la ficha de un niño que no lo marcó— o no apuntarlo.
--
-- Decisión de Jose, 18-12-2026, punto 6 de la ronda de pruebas: «Y sí al autogol
-- del rival que nos suma: modélalo.» Y el 19-12: en la columna Rival de la entrada
-- rápida, «En propia» se apunta con el dorsal del rival.
--
-- ── LA FORMA, Y POR QUÉ ES EL ESPEJO EXACTO DE LA DEL 28-11 ─────────────────
--   side='own' + type='goal' + player_id NULL + rival_dorsal = el del rival.
--
-- El marcador va por `side` (`computeScore`, `notify_goal`): un gol `own` nos suma,
-- sin tocar ninguno de los dos. Sin `player_id`, `countPlayerEvents` y la
-- consolidación no se lo apuntan a ningún niño (los dos saltan las filas sin
-- jugador). Y el autor queda guardado por la misma columna que usa cualquier otra
-- fila del rival: `rival_dorsal`, con su CHECK de 1–99.
--
-- Tampoco aquí hay tipo nuevo, ni columna, ni marca en `metadata`: la app que ya
-- está en los móviles cuenta este gol BIEN (es un `goal` de nuestro bando) y lo
-- rotula «—» (nombre de jugador nulo). Pierde el autor, no el resultado — el mismo
-- trato que aceptó la mig 20261128000000.
--
-- ── LO QUE CAMBIA ────────────────────────────────────────────────────────────
-- Se añade una CUARTA forma legal al CHECK `match_events_actor_by_side`:
--
--   1. side='own'                       → sin `rival_dorsal`.
--   2. side='rival' sin autor nuestro   → sin `player_id` ni `related_player_id`.
--   3. side='rival' + type='goal'       → autogol NUESTRO (jugador, sin dorsal).
--   4. side='own'   + type='goal'       → autogol DEL RIVAL: CON `rival_dorsal`,
--                                         SIN `player_id` ni `related_player_id`.
--
-- La forma 4 se abre SOLO para `goal` y exige que NO haya jugador: una fila no puede
-- declarar dos autores (es el mismo criterio que la forma 3). Una tarjeta, un
-- penalti o una falta nuestros con dorsal del rival siguen siendo imposibles, y la
-- pgTAP lo afirma.
--
-- ── SOBRE EL DROP/ADD ────────────────────────────────────────────────────────
-- Mismo patrón que 20261128000000: el constraint nuevo es ESTRICTAMENTE MÁS ANCHO
-- (las cuatro formas incluyen las tres de antes), así que la revalidación de las
-- filas existentes no puede fallar. El `add constraint` escanea `match_events` con
-- un lock exclusivo de milisegundos; mejor no aplicarlo con un partido en directo.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.match_events
  drop constraint match_events_actor_by_side;

alter table public.match_events
  add constraint match_events_actor_by_side check (
    -- 1. Nuestro: nunca con dorsal rival.
    (side = 'own' and rival_dorsal is null)
    -- 2. Del rival, sin autor nuestro: lo de siempre.
    or (side = 'rival' and player_id is null and related_player_id is null)
    -- 3. AUTOGOL NUESTRO: gol del rival marcado por un jugador nuestro.
    or (side = 'rival' and type = 'goal'
        and player_id is not null
        and rival_dorsal is null
        and related_player_id is null)
    -- 4. AUTOGOL DEL RIVAL: gol nuestro marcado por un jugador del rival (dorsal).
    or (side = 'own' and type = 'goal'
        and player_id is null
        and related_player_id is null
        and rival_dorsal is not null));

comment on table public.match_events is
  'F7 — log de eventos del partido en vivo (propio y rival). clock_seconds absoluto para minutos fiables (§6). id generado en cliente → reintento idempotente (§10). club_id derivado del evento. Un gol side=rival CON player_id nuestro es un AUTOGOL nuestro (mig 20261128000000): cuenta para el rival y NO para el jugador. Un gol side=own SIN player_id y CON rival_dorsal es un AUTOGOL DEL RIVAL (mig 20261134000000): nos suma y no se apunta a ningún jugador.';

-- ── Último vistazo (corre UNA vez, en el push) ───────────────────────────────
-- Afirma que el constraint quedó puesto (uno) e IMPRIME su definición. El
-- COMPORTAMIENTO lo mide supabase/tests/el_autogol_del_rival_nos_suma.sql.
do $$
declare
  v_n   integer;
  v_def text;
begin
  select count(*), max(pg_get_constraintdef(oid))
    into v_n, v_def
    from pg_constraint
   where conname = 'match_events_actor_by_side'
     and conrelid = 'public.match_events'::regclass;
  if v_n <> 1 then
    raise exception 'GUARD: esperaba 1 constraint match_events_actor_by_side, hay %', v_n;
  end if;
  raise notice 'match_events_actor_by_side recreado (1 constraint, 4 formas). Definición: %', v_def;
end $$;
