-- El director hace el cambio de temporada (decisión de Jose, 10-12-2026).
-- Migración 20261131000000_director_hace_el_cambio_de_temporada.sql.
--
-- Las cuatro funciones del rollover (open_next_season, place_players_in_upcoming,
-- unplace_player_from_upcoming, finalize_active_season) dejan pasar al director de
-- ESE club, igual que al admin_club. Siguen fuera el coordinador, el director de otro
-- club y el director dado de baja.
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise exception. Los rechazos
-- se comparan con sqlerrm = 'forbidden' exacto: cualquier otro error (no_upcoming,
-- dest_team_invalid…) también haría saltar la función y no probaría la guarda.
--
-- Flujo, en orden (cada paso de la dirección cambia el estado del siguiente):
--   N-open.   coordinador, director de otro club y director de baja → forbidden.
--   D1.       el director abre 2026-27: upcoming creada y el equipo clonado.
--   N-place.  los tres → forbidden.
--   D2.       el director coloca al jugador en el equipo de la upcoming (1).
--   N-unplace los tres → forbidden; el jugador sigue colocado.
--   D3.       el director lo quita (1) y lo vuelve a colocar (1).
--   N-final.  los tres → forbidden; la activa sigue siendo 2025-26.
--   D4.       el director finaliza: 2025-26 finalized, 2026-27 active, la membresía
--             de la activa cerrada al corte y la de la nueva abierta.
\ir helpers/auth_users.sql

begin;

insert into public.clubs (id, name, slug) values
  ('d1000000-0000-4000-8000-000000000001', 'Club Rollover Dir', 'club-rollover-dir'),
  ('d1000000-0000-4000-8000-000000000002', 'Club Rollover Dir B', 'club-rollover-dir-b');

select pg_temp.new_test_user('d1a00000-0000-4000-8000-0000000000d1', 'rdir@test.local', '{}'::jsonb);
select pg_temp.new_test_user('d1a00000-0000-4000-8000-0000000000c1', 'rcoord@test.local', '{}'::jsonb);
select pg_temp.new_test_user('d1a00000-0000-4000-8000-0000000000b1', 'rdirb@test.local', '{}'::jsonb);
select pg_temp.new_test_user('d1a00000-0000-4000-8000-0000000000e1', 'rdirbaja@test.local', '{}'::jsonb);

insert into public.memberships (profile_id, club_id, role, left_at) values
  ('d1a00000-0000-4000-8000-0000000000d1', 'd1000000-0000-4000-8000-000000000001', 'director',    null),
  ('d1a00000-0000-4000-8000-0000000000c1', 'd1000000-0000-4000-8000-000000000001', 'coordinador', null),
  ('d1a00000-0000-4000-8000-0000000000b1', 'd1000000-0000-4000-8000-000000000002', 'director',    null),
  ('d1a00000-0000-4000-8000-0000000000e1', 'd1000000-0000-4000-8000-000000000001', 'director',    now());

insert into public.categories (id, club_id, name, kind, half_duration_minutes, is_standard) values
  ('d1000000-0dd0-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'Infantil', 'infantil', 35, true);

insert into public.seasons (club_id, label, status) values
  ('d1000000-0000-4000-8000-000000000001', '2025-26', 'active');

insert into public.teams (id, category_id, season, name, format, color) values
  ('d1000000-0eee-4000-8000-000000000001', 'd1000000-0dd0-4000-8000-000000000001', '2025-26', 'Infantil A', 'F11', '#10B981');

insert into public.players (id, club_id, first_name, last_name, date_of_birth) values
  ('d1000000-0f00-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'Leo', 'Uno', '2012-03-01');

insert into public.team_members (player_id, team_id, joined_at) values
  ('d1000000-0f00-4000-8000-000000000001', 'd1000000-0eee-4000-8000-000000000001', '2025-09-01');

-- Premisa: el director activo cuenta como director; el de baja no cuenta.
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d1a00000-0000-4000-8000-0000000000d1","role":"authenticated"}';
do $$ begin
  if public.user_role_in_club('d1000000-0000-4000-8000-000000000001') is distinct from 'director' then
    raise exception 'FAIL[P1]: el director activo debería dar rol director';
  end if;
end $$;
set local "request.jwt.claims" = '{"sub":"d1a00000-0000-4000-8000-0000000000e1","role":"authenticated"}';
do $$ begin
  if public.user_role_in_club('d1000000-0000-4000-8000-000000000001') is not null then
    raise exception 'FAIL[P2]: el director de baja no debería tener rol en el club';
  end if;
end $$;
reset role;

-- Quién NO puede: los tres sujetos de los rechazos.
create temp table vetados (sub uuid, quien text);
insert into vetados values
  ('d1a00000-0000-4000-8000-0000000000c1', 'coordinador'),
  ('d1a00000-0000-4000-8000-0000000000b1', 'director de otro club'),
  ('d1a00000-0000-4000-8000-0000000000e1', 'director de baja');
grant select on vetados to authenticated;

-- Llama a una de las cuatro funciones como cada vetado y exige 'forbidden' exacto.
create function pg_temp.exige_forbidden(p_caso text, p_llamada text) returns void
language plpgsql as $$
declare r record; v_err text; v_n int := 0;
begin
  for r in select sub, quien from pg_temp.vetados loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', r.sub, 'role', 'authenticated')::text, true);
    v_err := null;
    begin
      execute p_llamada;
    exception when others then v_err := sqlerrm;
    end;
    if v_err is distinct from 'forbidden' then
      raise exception 'FAIL[%]: % debería recibir forbidden, recibió %', p_caso, r.quien, coalesce(v_err, 'éxito');
    end if;
    v_n := v_n + 1;
  end loop;
  if v_n <> 3 then raise exception 'FAIL[%]: se esperaban 3 vetados, se probaron %', p_caso, v_n; end if;
end $$;
grant execute on function pg_temp.exige_forbidden(text, text) to authenticated;

set local role authenticated;

-- ── N-open ───────────────────────────────────────────────────────────────────
select pg_temp.exige_forbidden('N-open',
  $q$select public.open_next_season('d1000000-0000-4000-8000-000000000001')$q$);

-- ── D1. el director abre 2026-27 ─────────────────────────────────────────────
set local "request.jwt.claims" = '{"sub":"d1a00000-0000-4000-8000-0000000000d1","role":"authenticated"}';
do $$
declare v_ret text; v_up int;
begin
  v_ret := public.open_next_season('d1000000-0000-4000-8000-000000000001');
  if v_ret is distinct from '2026-27' then raise exception 'FAIL[D1]: debería abrir 2026-27, dio %', v_ret; end if;
  select count(*) into v_up from public.teams
   where club_id = 'd1000000-0000-4000-8000-000000000001' and season = '2026-27';
  if v_up <> 1 then raise exception 'FAIL[D1]: debería clonarse 1 equipo a 2026-27, hay %', v_up; end if;
end $$;

reset role;
create temp table destino as
  select id from public.teams
   where club_id = 'd1000000-0000-4000-8000-000000000001' and season = '2026-27';
grant select on destino to authenticated;
do $$ begin
  if (select count(*) from pg_temp.destino) <> 1 then raise exception 'FAIL[D1b]: falta el equipo destino'; end if;
end $$;
set local role authenticated;

-- ── N-place ──────────────────────────────────────────────────────────────────
select pg_temp.exige_forbidden('N-place', format(
  $q$select public.place_players_in_upcoming('d1000000-0000-4000-8000-000000000001', %L, array['d1000000-0f00-4000-8000-000000000001']::uuid[])$q$,
  (select id from pg_temp.destino)));

-- ── D2. el director coloca al jugador ────────────────────────────────────────
set local "request.jwt.claims" = '{"sub":"d1a00000-0000-4000-8000-0000000000d1","role":"authenticated"}';
do $$
declare v_n int;
begin
  v_n := public.place_players_in_upcoming('d1000000-0000-4000-8000-000000000001',
    (select id from pg_temp.destino), array['d1000000-0f00-4000-8000-000000000001']::uuid[]);
  if v_n is distinct from 1 then raise exception 'FAIL[D2]: debería colocar 1, colocó %', v_n; end if;
end $$;

-- ── N-unplace ────────────────────────────────────────────────────────────────
select pg_temp.exige_forbidden('N-unplace', format(
  $q$select public.unplace_player_from_upcoming('d1000000-0000-4000-8000-000000000001', %L, 'd1000000-0f00-4000-8000-000000000001')$q$,
  (select id from pg_temp.destino)));

reset role;
do $$ begin
  if not exists (select 1 from public.team_members
                  where team_id = (select id from pg_temp.destino)
                    and player_id = 'd1000000-0f00-4000-8000-000000000001' and left_at is null) then
    raise exception 'FAIL[N-unplace]: tras los rechazos el jugador debería seguir colocado';
  end if;
end $$;
set local role authenticated;

-- ── D3. el director lo quita y lo vuelve a colocar ───────────────────────────
set local "request.jwt.claims" = '{"sub":"d1a00000-0000-4000-8000-0000000000d1","role":"authenticated"}';
do $$
declare v_n int;
begin
  v_n := public.unplace_player_from_upcoming('d1000000-0000-4000-8000-000000000001',
    (select id from pg_temp.destino), 'd1000000-0f00-4000-8000-000000000001');
  if v_n is distinct from 1 then raise exception 'FAIL[D3]: debería quitar 1, quitó %', v_n; end if;
  v_n := public.place_players_in_upcoming('d1000000-0000-4000-8000-000000000001',
    (select id from pg_temp.destino), array['d1000000-0f00-4000-8000-000000000001']::uuid[]);
  if v_n is distinct from 1 then raise exception 'FAIL[D3]: debería recolocar 1, colocó %', v_n; end if;
end $$;

-- ── N-final ──────────────────────────────────────────────────────────────────
select pg_temp.exige_forbidden('N-final',
  $q$select public.finalize_active_season('d1000000-0000-4000-8000-000000000001', date '2026-07-31')$q$);

reset role;
do $$ begin
  if not exists (select 1 from public.seasons
                  where club_id = 'd1000000-0000-4000-8000-000000000001' and label = '2025-26' and status = 'active') then
    raise exception 'FAIL[N-final]: tras los rechazos 2025-26 debería seguir activa';
  end if;
end $$;
set local role authenticated;

-- ── D4. el director finaliza ─────────────────────────────────────────────────
set local "request.jwt.claims" = '{"sub":"d1a00000-0000-4000-8000-0000000000d1","role":"authenticated"}';
do $$
declare v_ret text;
begin
  v_ret := public.finalize_active_season('d1000000-0000-4000-8000-000000000001', date '2026-07-31');
  if v_ret is distinct from '2026-27' then raise exception 'FAIL[D4]: la nueva activa debería ser 2026-27, dio %', v_ret; end if;
end $$;

reset role;
do $$ begin
  if (select status from public.seasons
       where club_id = 'd1000000-0000-4000-8000-000000000001' and label = '2025-26') is distinct from 'finalized' then
    raise exception 'FAIL[D4]: 2025-26 debería quedar finalized';
  end if;
  if (select status from public.seasons
       where club_id = 'd1000000-0000-4000-8000-000000000001' and label = '2026-27') is distinct from 'active' then
    raise exception 'FAIL[D4]: 2026-27 debería quedar active';
  end if;
  if (select left_at from public.team_members
       where team_id = 'd1000000-0eee-4000-8000-000000000001'
         and player_id = 'd1000000-0f00-4000-8000-000000000001') is distinct from date '2026-07-31' then
    raise exception 'FAIL[D4]: la membresía de 2025-26 debería cerrarse al corte';
  end if;
  if not exists (select 1 from public.team_members
                  where team_id = (select id from pg_temp.destino)
                    and player_id = 'd1000000-0f00-4000-8000-000000000001' and left_at is null) then
    raise exception 'FAIL[D4]: la membresía de 2026-27 debería seguir abierta';
  end if;
end $$;

rollback;
