-- El AUTOGOL DEL RIVAL nos suma (mig 20261134000000_el_autogol_del_rival_nos_suma).
--
-- Lo que se mide:
--   [0] PREMISA: el constraint existe Y un gol NUESTRO con este jugador entra bien.
--       `match_assert_player_in_team` levanta `check_violation` igual que el CHECK:
--       con un fixture mal montado, los rechazos de abajo pasarían por el motivo
--       equivocado. Este aserto distingue los dos rojos.
--   [1] AUTOGOL DEL RIVAL: side='own' + type='goal' + SIN jugador + dorsal → OK, y
--       la fila guarda el dorsal del rival como autor.
--   [2] Nos SUMA: el conteo por bando (el de `computeScore` y `notify_goal`) da 2-0.
--   [3] AVISA con nuestro marcador: `notify_goal` crea el push con own=2, rival=0.
--   [4] Gol nuestro con jugador Y dorsal → rechazado: no hay dos autores.
--   [5] TARJETA nuestra con dorsal del rival → rechazada: la forma 4 es SOLO de `goal`.
--   [6] PENALTI nuestro con dorsal del rival → rechazado (mismo motivo).
--   [7] El autogol NUESTRO de la mig 20261128 sigue entrando (la forma 3 no se tocó).
--   [8] Lo que la entrada rápida de la app escribe ahora en UN toque es legal:
--       córner en contra y falta del rival (propias, sin jugador, con su metadata)
--       y fuera de juego del rival SIN dorsal.
--
-- Estilo del repo: psql con ON_ERROR_STOP=1, aserciones con `raise exception`,
-- todo en una transaccion con ROLLBACK final.
\pset pager off
\set ON_ERROR_STOP on
\ir helpers/auth_users.sql

begin;

-- ── Fixture ──────────────────────────────────────────────────────────────────
insert into public.clubs (id, name, slug) values
  ('93100000-0000-4000-8000-000000000001', 'Club Suma', 'club-suma');

insert into public.categories (id, club_id, name) values
  ('93d00000-0000-4000-8000-000000000001', '93100000-0000-4000-8000-000000000001', 'Alevin');

insert into public.teams (id, category_id, name, format, color, season) values
  ('93e10000-0000-4000-8000-000000000001', '93d00000-0000-4000-8000-000000000001', 'Alevin A', 'F8', '#0EA5E9', '2026-27');

-- 1 entrenador (graba) · 2 seguidora (recibe el aviso).
select pg_temp.new_test_user('93a00000-0000-4000-8000-000000000001', 'coach@suma.test', '{}'::jsonb);
select pg_temp.new_test_user('93a00000-0000-4000-8000-000000000002', 'madre@suma.test', '{}'::jsonb);

insert into public.memberships (id, profile_id, club_id, role) values
  ('93550000-0000-4000-8000-000000000001', '93a00000-0000-4000-8000-000000000001', '93100000-0000-4000-8000-000000000001', 'entrenador_principal'),
  ('93550000-0000-4000-8000-000000000002', '93a00000-0000-4000-8000-000000000002', '93100000-0000-4000-8000-000000000001', 'jugador');

insert into public.team_staff (team_id, membership_id, staff_role) values
  ('93e10000-0000-4000-8000-000000000001', '93550000-0000-4000-8000-000000000001', 'entrenador_principal');

insert into public.team_follows (profile_id, team_id) values
  ('93a00000-0000-4000-8000-000000000002', '93e10000-0000-4000-8000-000000000001');

insert into public.players (id, club_id, first_name, last_name, date_of_birth) values
  ('93c00000-0000-4000-8000-000000000001', '93100000-0000-4000-8000-000000000001', 'Leo', 'Delantero', '2014-01-01');

insert into public.team_members (player_id, team_id, joined_at) values
  ('93c00000-0000-4000-8000-000000000001', '93e10000-0000-4000-8000-000000000001', '2026-08-01');

insert into public.events (id, club_id, team_id, type, title, starts_at, opponent_name, created_by) values
  ('93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001', '93e10000-0000-4000-8000-000000000001', 'match', 'Jornada 1', '2026-10-24 08:00:00+00', 'CD Rival', '93a00000-0000-4000-8000-000000000001');

-- Directo EN MARCHA con el reloj CONGELADO en 300 s: los goles entran frescos y
-- `notify_goal` les crea su push. Así [3] no depende del tiempo real.
insert into public.match_state (event_id, club_id, status) values
  ('93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001', 'live');

insert into public.match_periods (event_id, period, ordinal, base_offset_seconds, accumulated_seconds, running, last_started_at, ended) values
  ('93ee0000-0000-4000-8000-00000000000a', 'first_half', 1, 0, 300, false, null, true);

-- ── [0] PREMISA ──────────────────────────────────────────────────────────────
do $$
declare
  v_constraint integer;
  v_propios    integer;
begin
  select count(*) into v_constraint
    from pg_constraint
   where conname = 'match_events_actor_by_side'
     and conrelid = 'public.match_events'::regclass;
  if v_constraint <> 1 then
    raise exception 'FAIL [0]: esperaba 1 constraint match_events_actor_by_side, hay %', v_constraint;
  end if;

  insert into public.match_events (id, event_id, club_id, created_by, side, type, player_id, period, clock_seconds, display_minute)
    values ('93f00000-0000-4000-8000-000000000001', '93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
            '93a00000-0000-4000-8000-000000000001', 'own', 'goal', '93c00000-0000-4000-8000-000000000001', 'first_half', 290, 5);

  select count(*) into v_propios
    from public.match_events
   where event_id = '93ee0000-0000-4000-8000-00000000000a' and side = 'own';
  if v_propios <> 1 then
    raise exception 'FAIL [0]: esperaba 1 gol propio sembrado, hay %', v_propios;
  end if;
  raise notice '[0] OK: constraint puesto y el jugador 93c0…01 es valido en este partido (1 gol propio).';
end $$;

-- ── [1] El AUTOGOL DEL RIVAL entra, con el dorsal como autor ────────────────
do $$
declare
  v_dorsal integer;
  v_player uuid;
begin
  insert into public.match_events (id, event_id, club_id, created_by, side, type, rival_dorsal, period, clock_seconds, display_minute)
    values ('93f00000-0000-4000-8000-000000000002', '93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
            '93a00000-0000-4000-8000-000000000001', 'own', 'goal', 4, 'first_half', 295, 5);

  select rival_dorsal, player_id into v_dorsal, v_player
    from public.match_events where id = '93f00000-0000-4000-8000-000000000002';
  if v_dorsal is distinct from 4 or v_player is not null then
    raise exception 'FAIL [1]: el autogol del rival deberia guardar dorsal 4 y ningun jugador, guardo % / %', v_dorsal, v_player;
  end if;
  raise notice '[1] OK: autogol del rival guardado (dorsal 4, sin jugador).';
exception when check_violation then
  raise exception 'FAIL [1]: el autogol del rival (own + goal + dorsal, sin jugador) deberia permitirse: %', sqlerrm;
end $$;

-- ── [2] Nos SUMA ─────────────────────────────────────────────────────────────
do $$
declare
  v_own   integer;
  v_rival integer;
begin
  select count(*) filter (where side = 'own'),
         count(*) filter (where side = 'rival')
    into v_own, v_rival
    from public.match_events
   where event_id = '93ee0000-0000-4000-8000-00000000000a'
     and (type = 'goal' or (type = 'penalty' and metadata->>'outcome' = 'scored'));
  if v_own <> 2 or v_rival <> 0 then
    raise exception 'FAIL [2]: esperaba marcador 2-0 (el autogol del rival nos suma), salio %-%', v_own, v_rival;
  end if;
  raise notice '[2] OK: marcador 2-0 — el autogol del rival suma para nosotros.';
end $$;

-- ── [3] AVISA, con nuestro marcador ─────────────────────────────────────────
do $$
declare
  v_push  integer;
  v_own   text;
  v_rival text;
begin
  select count(*) into v_push
    from public.notifications
   where dedupe_key like 'goal:93f00000-0000-4000-8000-000000000002:%'
     and channel = 'push'
     and status = 'pending';
  if v_push <> 1 then
    raise exception 'FAIL [3]: esperaba 1 push pendiente del autogol del rival (la seguidora), hay %', v_push;
  end if;

  select payload->>'own', payload->>'rival' into v_own, v_rival
    from public.notifications
   where dedupe_key like 'goal:93f00000-0000-4000-8000-000000000002:%'
     and channel = 'push'
   limit 1;
  if v_own <> '2' or v_rival <> '0' then
    raise exception 'FAIL [3]: el aviso del autogol del rival deberia llevar 2-0, lleva %-%', v_own, v_rival;
  end if;
  raise notice '[3] OK: el autogol del rival avisa (1 push pendiente) y el payload dice 2-0.';
end $$;

-- ── [4] Gol nuestro con jugador Y dorsal → rechazado (no hay dos autores) ────
do $$ begin
  begin
    insert into public.match_events (event_id, club_id, created_by, side, type, player_id, rival_dorsal, period, clock_seconds)
      values ('93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
              '93a00000-0000-4000-8000-000000000001', 'own', 'goal', '93c00000-0000-4000-8000-000000000001', 7, 'first_half', 700);
    raise exception 'FAIL [4]: un gol nuestro con jugador Y dorsal deberia rechazarse';
  exception when check_violation then
    raise notice '[4] OK: rechazado el gol con dos autores.';
  end;
end $$;

-- ── [5] Tarjeta nuestra con dorsal del rival → rechazada ─────────────────────
do $$ begin
  begin
    insert into public.match_events (event_id, club_id, created_by, side, type, rival_dorsal, period, clock_seconds)
      values ('93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
              '93a00000-0000-4000-8000-000000000001', 'own', 'yellow_card', 7, 'first_half', 800);
    raise exception 'FAIL [5]: una tarjeta nuestra con dorsal del rival deberia rechazarse';
  exception when check_violation then
    raise notice '[5] OK: la forma 4 es SOLO para goal (tarjeta rechazada).';
  end;
end $$;

-- ── [6] Penalti nuestro con dorsal del rival → rechazado ─────────────────────
do $$ begin
  begin
    insert into public.match_events (event_id, club_id, created_by, side, type, rival_dorsal, metadata, period, clock_seconds)
      values ('93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
              '93a00000-0000-4000-8000-000000000001', 'own', 'penalty', 7,
              '{"outcome":"scored"}'::jsonb, 'first_half', 900);
    raise exception 'FAIL [6]: un penalti nuestro con dorsal del rival deberia rechazarse';
  exception when check_violation then
    raise notice '[6] OK: el penalti nuestro sigue siendo por jugador.';
  end;
end $$;

-- ── [7] El autogol NUESTRO (forma 3) sigue entrando ──────────────────────────
do $$ begin
  insert into public.match_events (id, event_id, club_id, created_by, side, type, player_id, period, clock_seconds, display_minute)
    values ('93f00000-0000-4000-8000-000000000007', '93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
            '93a00000-0000-4000-8000-000000000001', 'rival', 'goal', '93c00000-0000-4000-8000-000000000001', 'first_half', 1000, 17);
  raise notice '[7] OK: el autogol nuestro (rival + goal + jugador) sigue entrando.';
exception when check_violation then
  raise exception 'FAIL [7]: el autogol nuestro deberia seguir permitiendose: %', sqlerrm;
end $$;

-- ── [8] Las filas de UN toque de la entrada rápida son legales ───────────────
do $$
declare v_n integer;
begin
  -- Córner en contra (propio, sin jugador).
  insert into public.match_events (id, event_id, club_id, created_by, side, type, metadata, period, clock_seconds, display_minute)
    values ('93f00000-0000-4000-8000-000000000008', '93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
            '93a00000-0000-4000-8000-000000000001', 'own', 'corner', '{"corner_side":"against"}'::jsonb, 'first_half', 1100, 19);
  -- Falta del rival = falta RECIBIDA (propia), sin jugador.
  insert into public.match_events (id, event_id, club_id, created_by, side, type, metadata, period, clock_seconds, display_minute)
    values ('93f00000-0000-4000-8000-000000000009', '93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
            '93a00000-0000-4000-8000-000000000001', 'own', 'foul', '{"foul_kind":"received"}'::jsonb, 'first_half', 1150, 20);
  -- Fuera de juego del rival, SIN dorsal.
  insert into public.match_events (id, event_id, club_id, created_by, side, type, period, clock_seconds, display_minute)
    values ('93f00000-0000-4000-8000-00000000000a', '93ee0000-0000-4000-8000-00000000000a', '93100000-0000-4000-8000-000000000001',
            '93a00000-0000-4000-8000-000000000001', 'rival', 'offside', 'first_half', 1200, 21);

  select count(*) into v_n
    from public.match_events
   where id in ('93f00000-0000-4000-8000-000000000008',
                '93f00000-0000-4000-8000-000000000009',
                '93f00000-0000-4000-8000-00000000000a');
  if v_n <> 3 then
    raise exception 'FAIL [8]: esperaba las 3 filas de un toque guardadas, hay %', v_n;
  end if;
  raise notice '[8] OK: córner en contra, falta del rival y fuera de juego del rival sin dorsal entran.';
exception when check_violation then
  raise exception 'FAIL [8]: una fila de un toque de la entrada rápida fue rechazada: %', sqlerrm;
end $$;

rollback;
