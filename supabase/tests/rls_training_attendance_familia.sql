-- La familia solo lee la asistencia de SUS hijos (decisión de Jose, 10-12-2026).
-- Migración 20261132000000_asistencia_la_familia_solo_lee_la_de_sus_hijos.sql.
--
-- Antes, una cuenta de familia leía el código (lesionado, enfermo…) y las notas de
-- los compañeros de equipo de su hijo. Ahora la cuenta con rol 'jugador' solo lee las
-- filas de los jugadores vinculados a ella; el staff sigue igual.
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise exception.
-- Los datos los inserta el ADMIN con su sesión (como en la app), no postgres.
--
-- Casos (club A: equipo HIJO con Hijo, Compi y Adulto; equipo OTRO con Ajeno; un
-- entreno pasado por equipo, con asistencia de los cuatro):
--   P.   premisa: el admin del club ve las 4 filas.
--   F1.  familia ve a su hijo (1)          — control positivo de F2.
--   F2.  familia NO ve al compañero (0)    — el hueco cerrado.
--   F3.  familia NO ve al de otro equipo (0).
--   J1.  cuenta 'self' de un jugador adulto: se ve a sí mismo (1) y no al compañero (0).
--   S1.  entrenador principal del equipo ve a los tres de su equipo (3).
--   S2.  coordinador del equipo ve al compañero (1), como antes (la RLS de events solo
--        le enseña los equipos que coordina).
--   B1.  familia dada de baja del club: ni a su hijo (0).
--   X1.  admin de otro club: 0.
\ir helpers/auth_users.sql

begin;

insert into public.clubs (id, name, slug) values
  ('a7a70000-0000-4000-8000-000000000001', 'Club Asis Fam', 'club-asis-fam'),
  ('a7a70000-0000-4000-8000-000000000002', 'Club Asis Fam B', 'club-asis-fam-b');

insert into public.categories (id, club_id, name) values
  ('a7a70000-0ca0-4000-8000-000000000001', 'a7a70000-0000-4000-8000-000000000001', 'Cat Asis Fam');

insert into public.teams (id, category_id, name, format, color, season) values
  ('a7a70000-0eee-4000-8000-00000000000a', 'a7a70000-0ca0-4000-8000-000000000001', 'Equipo Hijo', 'F7', '#10B981', '2025-26'),
  ('a7a70000-0eee-4000-8000-00000000000b', 'a7a70000-0ca0-4000-8000-000000000001', 'Equipo Otro', 'F7', '#10B981', '2025-26');

select pg_temp.new_test_user('a7a70000-0000-4000-8000-0000000000ad', 'asisfam-admin@test.local', '{}'::jsonb);
select pg_temp.new_test_user('a7a70000-0000-4000-8000-0000000000e1', 'asisfam-ppal@test.local', '{}'::jsonb);
select pg_temp.new_test_user('a7a70000-0000-4000-8000-0000000000c0', 'asisfam-coord@test.local', '{}'::jsonb);
select pg_temp.new_test_user('a7a70000-0000-4000-8000-0000000000fa', 'asisfam-familia@test.local', '{}'::jsonb);
select pg_temp.new_test_user('a7a70000-0000-4000-8000-0000000005e1', 'asisfam-self@test.local', '{}'::jsonb);
select pg_temp.new_test_user('a7a70000-0000-4000-8000-0000000000ba', 'asisfam-baja@test.local', '{}'::jsonb);
select pg_temp.new_test_user('a7a70000-0000-4000-8000-0000000000b2', 'asisfam-adminb@test.local', '{}'::jsonb);

insert into public.memberships (id, profile_id, club_id, role, left_at) values
  ('a7a70000-0a00-4000-8000-0000000000ad', 'a7a70000-0000-4000-8000-0000000000ad', 'a7a70000-0000-4000-8000-000000000001', 'admin_club', null),
  ('a7a70000-0a00-4000-8000-0000000000e1', 'a7a70000-0000-4000-8000-0000000000e1', 'a7a70000-0000-4000-8000-000000000001', 'entrenador_principal', null),
  ('a7a70000-0a00-4000-8000-0000000000c0', 'a7a70000-0000-4000-8000-0000000000c0', 'a7a70000-0000-4000-8000-000000000001', 'coordinador', null),
  ('a7a70000-0a00-4000-8000-0000000000fa', 'a7a70000-0000-4000-8000-0000000000fa', 'a7a70000-0000-4000-8000-000000000001', 'jugador', null),
  ('a7a70000-0a00-4000-8000-0000000005e1', 'a7a70000-0000-4000-8000-0000000005e1', 'a7a70000-0000-4000-8000-000000000001', 'jugador', null),
  ('a7a70000-0a00-4000-8000-0000000000ba', 'a7a70000-0000-4000-8000-0000000000ba', 'a7a70000-0000-4000-8000-000000000001', 'jugador', now()),
  ('a7a70000-0a00-4000-8000-0000000000b2', 'a7a70000-0000-4000-8000-0000000000b2', 'a7a70000-0000-4000-8000-000000000002', 'admin_club', null);

insert into public.team_staff (team_id, membership_id, staff_role) values
  ('a7a70000-0eee-4000-8000-00000000000a', 'a7a70000-0a00-4000-8000-0000000000e1', 'entrenador_principal'),
  ('a7a70000-0eee-4000-8000-00000000000a', 'a7a70000-0a00-4000-8000-0000000000c0', 'coordinador');

insert into public.players (id, club_id, first_name, last_name, date_of_birth) values
  ('a7a70000-0f00-4000-8000-00000000000a', 'a7a70000-0000-4000-8000-000000000001', 'Hijo',   'Fam',  '2014-01-01'),
  ('a7a70000-0f00-4000-8000-00000000000c', 'a7a70000-0000-4000-8000-000000000001', 'Compi',  'Fam',  '2014-01-01'),
  ('a7a70000-0f00-4000-8000-0000000000ad', 'a7a70000-0000-4000-8000-000000000001', 'Adulto', 'Fam',  '2000-01-01'),
  ('a7a70000-0f00-4000-8000-00000000000b', 'a7a70000-0000-4000-8000-000000000001', 'Ajeno',  'Otro', '2014-01-01');

insert into public.player_accounts (player_id, profile_id, relation) values
  ('a7a70000-0f00-4000-8000-00000000000a', 'a7a70000-0000-4000-8000-0000000000fa',   'parent'),
  ('a7a70000-0f00-4000-8000-0000000000ad', 'a7a70000-0000-4000-8000-0000000005e1', 'self'),
  ('a7a70000-0f00-4000-8000-00000000000a', 'a7a70000-0000-4000-8000-0000000000ba',   'parent');

insert into public.team_members (team_id, player_id, joined_at) values
  ('a7a70000-0eee-4000-8000-00000000000a', 'a7a70000-0f00-4000-8000-00000000000a', (current_date - 30)),
  ('a7a70000-0eee-4000-8000-00000000000a', 'a7a70000-0f00-4000-8000-00000000000c', (current_date - 30)),
  ('a7a70000-0eee-4000-8000-00000000000a', 'a7a70000-0f00-4000-8000-0000000000ad', (current_date - 30)),
  ('a7a70000-0eee-4000-8000-00000000000b', 'a7a70000-0f00-4000-8000-00000000000b', (current_date - 30));

insert into public.events (id, club_id, team_id, type, title, starts_at, created_by) values
  ('a7a70000-0e70-4000-8000-00000000000a', 'a7a70000-0000-4000-8000-000000000001', 'a7a70000-0eee-4000-8000-00000000000a',
   'training', 'Entreno Hijo', current_timestamp - interval '3 days', 'a7a70000-0000-4000-8000-0000000000ad'),
  ('a7a70000-0e70-4000-8000-00000000000b', 'a7a70000-0000-4000-8000-000000000001', 'a7a70000-0eee-4000-8000-00000000000b',
   'training', 'Entreno Otro', current_timestamp - interval '3 days', 'a7a70000-0000-4000-8000-0000000000ad');

-- Helper: cuántas filas ve la sesión actual de un jugador dado (o de todos).
create or replace function pg_temp.visibles(p_player uuid default null) returns int
language sql as $$
  select count(*)::int from public.training_attendance ta
   where ta.event_id in ('a7a70000-0e70-4000-8000-00000000000a', 'a7a70000-0e70-4000-8000-00000000000b')
     and (p_player is null or ta.player_id = p_player)
$$;

-- La asistencia la pasa el admin, con su sesión.
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a7a70000-0000-4000-8000-0000000000ad","role":"authenticated"}';
insert into public.training_attendance (event_id, player_id, code, notes, recorded_by) values
  ('a7a70000-0e70-4000-8000-00000000000a', 'a7a70000-0f00-4000-8000-00000000000a', 'presente',  null,             'a7a70000-0000-4000-8000-0000000000ad'),
  ('a7a70000-0e70-4000-8000-00000000000a', 'a7a70000-0f00-4000-8000-00000000000c', 'enfermo',   'nota del compi', 'a7a70000-0000-4000-8000-0000000000ad'),
  ('a7a70000-0e70-4000-8000-00000000000a', 'a7a70000-0f00-4000-8000-0000000000ad', 'presente',  null,             'a7a70000-0000-4000-8000-0000000000ad'),
  ('a7a70000-0e70-4000-8000-00000000000b', 'a7a70000-0f00-4000-8000-00000000000b', 'lesionado', 'nota del ajeno',  'a7a70000-0000-4000-8000-0000000000ad');

-- P. premisa: el admin ve las 4.
do $$ begin
  if pg_temp.visibles() <> 4 then
    raise exception 'FAIL [P]: el admin debería ver 4 filas, ve %', pg_temp.visibles();
  end if;
end $$;

-- F1–F3. familia.
set local "request.jwt.claims" = '{"sub":"a7a70000-0000-4000-8000-0000000000fa","role":"authenticated"}';
do $$ begin
  if pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000a') <> 1 then
    raise exception 'FAIL [F1]: la familia debería ver a su hijo (1), ve %',
      pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000a');
  end if;
  if pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000c') <> 0 then
    raise exception 'FAIL [F2]: la familia NO debería ver al compañero, ve %',
      pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000c');
  end if;
  if pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000b') <> 0 then
    raise exception 'FAIL [F3]: la familia NO debería ver a uno de otro equipo, ve %',
      pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000b');
  end if;
  if pg_temp.visibles() <> 1 then
    raise exception 'FAIL [F*]: la familia debería ver 1 fila en total, ve %', pg_temp.visibles();
  end if;
end $$;

-- J1. cuenta 'self' de un jugador adulto.
set local "request.jwt.claims" = '{"sub":"a7a70000-0000-4000-8000-0000000005e1","role":"authenticated"}';
do $$ begin
  if pg_temp.visibles('a7a70000-0f00-4000-8000-0000000000ad') <> 1 then
    raise exception 'FAIL [J1]: el jugador adulto debería verse a sí mismo (1), ve %',
      pg_temp.visibles('a7a70000-0f00-4000-8000-0000000000ad');
  end if;
  if pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000c') <> 0 then
    raise exception 'FAIL [J1]: el jugador adulto NO debería ver al compañero, ve %',
      pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000c');
  end if;
end $$;

-- S1. entrenador principal del equipo.
set local "request.jwt.claims" = '{"sub":"a7a70000-0000-4000-8000-0000000000e1","role":"authenticated"}';
do $$ begin
  if pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000c') <> 1 then
    raise exception 'FAIL [S1]: el entrenador debería ver al compañero (1), ve %',
      pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000c');
  end if;
end $$;

-- S2. coordinador del equipo: como antes, ve al compañero.
set local "request.jwt.claims" = '{"sub":"a7a70000-0000-4000-8000-0000000000c0","role":"authenticated"}';
do $$ begin
  if pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000c') <> 1 then
    raise exception 'FAIL [S2]: el coordinador debería ver al compañero (1), ve %',
      pg_temp.visibles('a7a70000-0f00-4000-8000-00000000000c');
  end if;
end $$;

-- B1. familia dada de baja: ni a su hijo.
set local "request.jwt.claims" = '{"sub":"a7a70000-0000-4000-8000-0000000000ba","role":"authenticated"}';
do $$ begin
  if pg_temp.visibles() <> 0 then
    raise exception 'FAIL [B1]: la familia de baja no debería ver nada, ve %', pg_temp.visibles();
  end if;
end $$;

-- X1. admin de otro club.
set local "request.jwt.claims" = '{"sub":"a7a70000-0000-4000-8000-0000000000b2","role":"authenticated"}';
do $$ begin
  if pg_temp.visibles() <> 0 then
    raise exception 'FAIL [X1]: el admin de otro club no debería ver nada, ve %', pg_temp.visibles();
  end if;
end $$;

reset role;
rollback;
