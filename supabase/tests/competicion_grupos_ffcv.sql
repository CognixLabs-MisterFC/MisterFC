-- Competición: los grupos de la FFCV, sus partidos, su clasificación y las sanciones.
-- Verifica la migración 20261136000000_competicion_grupos_ffcv.sql.
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise 'FAIL[...]'; el actor se
-- cambia con `request.jwt.claims` y las aserciones de AUSENCIA las lee `postgres`, que ve
-- todas las filas (un «0» leído con el rol que no ve la fila no afirmaría nada).
--
-- Montaje. Tres clubes, cada uno con un equipo en la MISMA competición (100):
--   · Club A · equipo en temporada 22, grupo 200  → el grupo G (22/100/200).
--   · Club B · equipo en temporada 22, grupo 201  → mismo torneo, OTRO grupo (G2).
--   · Club C · equipo en temporada 23, grupo 200  → mismo grupo y torneo, OTRA temporada.
-- B y C fallan cada uno en UN código: si el puente club→grupo mirase solo dos de los tres,
-- uno de ellos vería G.
--
-- Casos:
--   T1. CONTROL POSITIVO de escritura: el superadmin crea G y G2, un partido jugado de G,
--       su clasificación (2 filas) y sanciones de dos equipos de G (2 del 9001, 1 del 9100).
--       Y crea G3, un grupo SIN ningún equipo vinculado, y lo lee: él descarga antes de que
--       haya equipo, y su acceso por `user_role_in_club` no le llega a un grupo sin equipo.
--   T2. Club A lee G, su partido, su clasificación y sus sanciones, con CADA rol que lo ve:
--       director, familia (rol `jugador`) y seguidor del club (sin membership) → 1/1/2/3.
--   T3. Club B (otro grupo) y club C (otra temporada) leen 0 de G. Antes, cada uno lee SU
--       grupo cuando lo hay (B lee G2: 1), para que su 0 en G no sea un rol roto; y desde
--       postgres se afirma que las filas de G existen.
--   T4. Un usuario sin club no lee nada (0) y `anon` no tiene privilegios.
--   T5. El director de A no escribe: crear grupo, crear partido, actualizar partido,
--       sustituir la clasificación y sustituir sanciones → 42501; todo sigue intacto.
--   T6. Nadie borra partidos: ni el superadmin (sin policy de DELETE → 0 filas; el partido
--       sigue).
--   T7. CERO FILAS NO BORRA (decisión de Jose, 19-12): sustituir la clasificación o las
--       sanciones con un array vacío → 22023, y lo que había sigue entero.
--       Sustituir de verdad: la clasificación pasa de 2 filas a 1, la nueva; las sanciones
--       del 9001 pasan de 2 a 1 y las del 9100 (mismo grupo) siguen con 1. El equipo lo pone
--       el parámetro: una fila que diga otro `team_code` cae en el del parámetro.
--   T8. Los CHECK: un gol sin el otro, «jugado» sin resultado, jornada 0, hora sin fecha,
--       estado desconocido, posición 0, recuento negativo, sancionado que no es jugador,
--       entrenador ni delegado, sanción de 0 partidos → 23514; acta repetida en el
--       grupo, posición repetida y código de equipo repetido → 23505; puntos NEGATIVOS
--       entran (sanción federativa).
\ir helpers/auth_users.sql

begin;

select pg_temp.new_test_user('c0e00000-0000-4000-8000-000000000001', 'comp-super@test.local',  '{"full_name":"Super"}'::jsonb);
select pg_temp.new_test_user('c0e00000-0000-4000-8000-000000000002', 'comp-dir-a@test.local',  '{"full_name":"Dir A"}'::jsonb);
select pg_temp.new_test_user('c0e00000-0000-4000-8000-000000000003', 'comp-fam-a@test.local',  '{"full_name":"Fam A"}'::jsonb);
select pg_temp.new_test_user('c0e00000-0000-4000-8000-000000000004', 'comp-seg-a@test.local',  '{"full_name":"Seg A"}'::jsonb);
select pg_temp.new_test_user('c0e00000-0000-4000-8000-000000000005', 'comp-dir-b@test.local',  '{"full_name":"Dir B"}'::jsonb);
select pg_temp.new_test_user('c0e00000-0000-4000-8000-000000000006', 'comp-dir-c@test.local',  '{"full_name":"Dir C"}'::jsonb);
select pg_temp.new_test_user('c0e00000-0000-4000-8000-000000000007', 'comp-nadie@test.local',  '{"full_name":"Nadie"}'::jsonb);

insert into public.platform_admins (profile_id) values ('c0e00000-0000-4000-8000-000000000001');

insert into public.clubs (id, name, slug) values
  ('c0e10000-0000-4000-8000-0000000000a0', 'Club Comp A', 'club-comp-a'),
  ('c0e10000-0000-4000-8000-0000000000b0', 'Club Comp B', 'club-comp-b'),
  ('c0e10000-0000-4000-8000-0000000000c0', 'Club Comp C', 'club-comp-c');

insert into public.memberships (id, profile_id, club_id, role) values
  ('c0e20000-0000-4000-8000-000000000002', 'c0e00000-0000-4000-8000-000000000002', 'c0e10000-0000-4000-8000-0000000000a0', 'director'),
  ('c0e20000-0000-4000-8000-000000000003', 'c0e00000-0000-4000-8000-000000000003', 'c0e10000-0000-4000-8000-0000000000a0', 'jugador'),
  ('c0e20000-0000-4000-8000-000000000005', 'c0e00000-0000-4000-8000-000000000005', 'c0e10000-0000-4000-8000-0000000000b0', 'director'),
  ('c0e20000-0000-4000-8000-000000000006', 'c0e00000-0000-4000-8000-000000000006', 'c0e10000-0000-4000-8000-0000000000c0', 'director');

insert into public.categories (id, club_id, name) values
  ('c0e30000-0000-4000-8000-0000000000a0', 'c0e10000-0000-4000-8000-0000000000a0', 'Infantil'),
  ('c0e30000-0000-4000-8000-0000000000b0', 'c0e10000-0000-4000-8000-0000000000b0', 'Infantil'),
  ('c0e30000-0000-4000-8000-0000000000c0', 'c0e10000-0000-4000-8000-0000000000c0', 'Infantil');

insert into public.teams (id, category_id, name, format, color, season,
                          ffcv_team_code, ffcv_season_code, ffcv_competition_code, ffcv_group_code) values
  ('c0e40000-0000-4000-8000-0000000000a0', 'c0e30000-0000-4000-8000-0000000000a0', 'Infantil A', 'F11', '#10B981', '2026-27', '9001', '22', '100', '200'),
  ('c0e40000-0000-4000-8000-0000000000b0', 'c0e30000-0000-4000-8000-0000000000b0', 'Infantil B', 'F11', '#10B981', '2026-27', '9002', '22', '100', '201'),
  ('c0e40000-0000-4000-8000-0000000000c0', 'c0e30000-0000-4000-8000-0000000000c0', 'Infantil C', 'F11', '#10B981', '2027-28', '9003', '23', '100', '200');

-- El seguidor: sigue a un jugador del club A y NO tiene membership.
insert into public.players (id, club_id, first_name, last_name, date_of_birth) values
  ('c0e50000-0000-4000-8000-0000000000a1', 'c0e10000-0000-4000-8000-0000000000a0', 'P', 'Seguido', '2013-04-12');
insert into public.player_spectators (spectator_profile_id, player_id) values
  ('c0e00000-0000-4000-8000-000000000004', 'c0e50000-0000-4000-8000-0000000000a1');

-- ══════════ T1 · CONTROL POSITIVO: el superadmin escribe ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e00000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
declare n int; v_super boolean;
begin
  select public.is_superadmin() into v_super;
  if v_super is not true then
    raise exception 'FAIL[T1]: el actor no es superadmin; el resto del caso no mide nada';
  end if;

  insert into public.ffcv_groups (id, season_code, competition_code, group_code) values
    ('c0e60000-0000-4000-8000-000000000001', '22', '100', '200'),
    ('c0e60000-0000-4000-8000-000000000002', '22', '100', '201');
  get diagnostics n = row_count;
  if n <> 2 then raise exception 'FAIL[T1]: el superadmin debía crear los dos grupos (filas=%)', n; end if;

  insert into public.ffcv_group_matches (group_id, acta_code, round, match_date, kickoff_time,
      home_team_code, home_team_name, away_team_code, away_team_name, home_goals, away_goals, status)
  values ('c0e60000-0000-4000-8000-000000000001', '7001', 1, '2026-09-20', '10:00',
          '9001', 'Infantil A', '9100', 'Rival', 2, 1, 'jugado');
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL[T1]: el superadmin debía crear el partido (filas=%)', n; end if;

  insert into public.ffcv_group_matches (group_id, acta_code, round, home_team_name, away_team_name, status)
  values ('c0e60000-0000-4000-8000-000000000002', '7101', 1, 'Infantil B', 'Otro', 'pendiente');

  select public.ffcv_sustituir_clasificacion('c0e60000-0000-4000-8000-000000000001', '[
    {"position":1,"team_code":"9001","team_name":"Infantil A","played":1,"won":1,"drawn":0,"lost":0,"goals_for":2,"goals_against":1,"points":3},
    {"position":2,"team_code":"9100","team_name":"Rival","played":1,"won":0,"drawn":0,"lost":1,"goals_for":1,"goals_against":2,"points":0}
  ]'::jsonb) into n;
  if n <> 2 then raise exception 'FAIL[T1]: la clasificación debía entrar con 2 filas (devolvió %)', n; end if;

  select public.ffcv_sustituir_sanciones('c0e60000-0000-4000-8000-000000000001', '9001', '[
    {"person_kind":"jugador","person_name":"Jugador Uno","sanctioned_on":"2026-09-21","matches_banned":1,"reason":"Doble amarilla"},
    {"person_kind":"entrenador","person_name":"Míster Dos"}
  ]'::jsonb) into n;
  if n <> 2 then raise exception 'FAIL[T1]: las sanciones del 9001 debían entrar con 2 filas (devolvió %)', n; end if;
  select public.ffcv_sustituir_sanciones('c0e60000-0000-4000-8000-000000000001', '9100',
    '[{"person_kind":"delegado","person_name":"Delegado Rival"}]'::jsonb) into n;
  if n <> 1 then raise exception 'FAIL[T1]: la sanción del 9100 debía entrar (devolvió %)', n; end if;

  insert into public.ffcv_groups (id, season_code, competition_code, group_code) values
    ('c0e60000-0000-4000-8000-000000000003', '22', '100', '298');
  select count(*) into n from public.ffcv_groups where id = 'c0e60000-0000-4000-8000-000000000003';
  if n <> 1 then
    raise exception 'FAIL[T1]: el superadmin debía leer un grupo sin equipo vinculado (filas=%)', n;
  end if;

  raise notice 'T1 ok: el superadmin crea 3 grupos (uno sin equipo, y lo lee), sus partidos, una clasificación de 2 y 3 sanciones';
end $$;

-- ══════════ T2 · club A lee G con cada rol que lo ve ══════════
do $$
declare
  v_actor text;
  v_nombre text;
  ng int; nm int; ns int; nx int;
begin
  for v_actor, v_nombre in values
    ('c0e00000-0000-4000-8000-000000000002', 'director'),
    ('c0e00000-0000-4000-8000-000000000003', 'familia'),
    ('c0e00000-0000-4000-8000-000000000004', 'seguidor')
  loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_actor, 'role', 'authenticated')::text, true);
    select count(*) into ng from public.ffcv_groups where id = 'c0e60000-0000-4000-8000-000000000001';
    select count(*) into nm from public.ffcv_group_matches where group_id = 'c0e60000-0000-4000-8000-000000000001';
    select count(*) into ns from public.ffcv_group_standings where group_id = 'c0e60000-0000-4000-8000-000000000001';
    select count(*) into nx from public.ffcv_group_sanctions where group_id = 'c0e60000-0000-4000-8000-000000000001';
    if (ng, nm, ns, nx) is distinct from (1, 1, 2, 3) then
      raise exception 'FAIL[T2]: club A, como %, debía leer G (grupo/partidos/clasif/sanciones = %/%/%/%, esperado 1/1/2/3)',
        v_nombre, ng, nm, ns, nx;
    end if;
    raise notice 'T2 ok: club A, como %, lee G (1/1/2/3)', v_nombre;
  end loop;
end $$;

-- ══════════ T3 · otro grupo y otra temporada no lo ven ══════════
set local "request.jwt.claims" = '{"sub":"c0e00000-0000-4000-8000-000000000005","role":"authenticated"}';

do $$
declare n int;
begin
  select count(*) into n from public.ffcv_groups where id = 'c0e60000-0000-4000-8000-000000000002';
  if n <> 1 then
    raise exception 'FAIL[T3]: el director de B debía leer SU grupo G2, o su 0 en G no mide nada (filas=%)', n;
  end if;
  select count(*) into n from public.ffcv_groups where id = 'c0e60000-0000-4000-8000-000000000001';
  if n <> 0 then raise exception 'FAIL[T3]: el director de B (otro grupo) ve G (filas=%)', n; end if;
  select count(*) into n from public.ffcv_group_matches where group_id = 'c0e60000-0000-4000-8000-000000000001';
  if n <> 0 then raise exception 'FAIL[T3]: el director de B ve los partidos de G (filas=%)', n; end if;
  select count(*) into n from public.ffcv_group_standings where group_id = 'c0e60000-0000-4000-8000-000000000001';
  if n <> 0 then raise exception 'FAIL[T3]: el director de B ve la clasificación de G (filas=%)', n; end if;
  select count(*) into n from public.ffcv_group_sanctions where group_id = 'c0e60000-0000-4000-8000-000000000001';
  if n <> 0 then raise exception 'FAIL[T3]: el director de B ve las sanciones de G (filas=%)', n; end if;
  raise notice 'T3 ok: el director de B lee G2 (1) y nada de G (0/0/0/0)';
end $$;

set local "request.jwt.claims" = '{"sub":"c0e00000-0000-4000-8000-000000000006","role":"authenticated"}';

do $$
declare n int;
begin
  select count(*) into n from public.teams where id = 'c0e40000-0000-4000-8000-0000000000c0';
  if n <> 1 then
    raise exception 'FAIL[T3]: el director de C debía ver su equipo, o su 0 en G no mide nada (filas=%)', n;
  end if;
  select count(*) into n from public.ffcv_groups;
  if n <> 0 then raise exception 'FAIL[T3]: el director de C (otra temporada) ve algún grupo (filas=%)', n; end if;
  select count(*) into n from public.ffcv_group_matches;
  if n <> 0 then raise exception 'FAIL[T3]: el director de C ve partidos (filas=%)', n; end if;
  select count(*) into n from public.ffcv_group_standings;
  if n <> 0 then raise exception 'FAIL[T3]: el director de C ve clasificación (filas=%)', n; end if;
  select count(*) into n from public.ffcv_group_sanctions;
  if n <> 0 then raise exception 'FAIL[T3]: el director de C ve sanciones (filas=%)', n; end if;
  raise notice 'T3 ok: el director de C (otra temporada) ve su equipo y ningún grupo';
end $$;

reset role;
do $$
declare ng int; nm int; ns int; nx int;
begin
  select count(*) into ng from public.ffcv_groups where id = 'c0e60000-0000-4000-8000-000000000001';
  select count(*) into nm from public.ffcv_group_matches where group_id = 'c0e60000-0000-4000-8000-000000000001';
  select count(*) into ns from public.ffcv_group_standings where group_id = 'c0e60000-0000-4000-8000-000000000001';
  select count(*) into nx from public.ffcv_group_sanctions where group_id = 'c0e60000-0000-4000-8000-000000000001';
  if (ng, nm, ns, nx) is distinct from (1, 1, 2, 3) then
    raise exception 'FAIL[T3]: las filas de G tenían que existir para que los 0 signifiquen algo (%/%/%/%)', ng, nm, ns, nx;
  end if;
  raise notice 'T3 ok: y las filas de G existen (1/1/2/3)';
end $$;

-- ══════════ T4 · sin club, nada; anon, sin privilegios ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e00000-0000-4000-8000-000000000007","role":"authenticated"}';

do $$
declare n int;
begin
  select (select count(*) from public.ffcv_groups)
       + (select count(*) from public.ffcv_group_matches)
       + (select count(*) from public.ffcv_group_standings)
       + (select count(*) from public.ffcv_group_sanctions) into n;
  if n <> 0 then raise exception 'FAIL[T4]: un usuario sin club lee filas de la competición (%)', n; end if;
  raise notice 'T4 ok: un usuario sin club no lee nada';
end $$;

reset role;
do $$
declare v_tabla text;
begin
  foreach v_tabla in array array['ffcv_groups', 'ffcv_group_matches', 'ffcv_group_standings', 'ffcv_group_sanctions'] loop
    if has_table_privilege('anon', 'public.' || v_tabla, 'select, insert, update, delete') then
      raise exception 'FAIL[T4]: anon tiene privilegios sobre %', v_tabla;
    end if;
  end loop;
  raise notice 'T4 ok: anon sin privilegios en las cuatro tablas';
end $$;

-- ══════════ T5 · el director de A no escribe ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e00000-0000-4000-8000-000000000002","role":"authenticated"}';

do $$
declare n int;
begin
  begin
    insert into public.ffcv_groups (season_code, competition_code, group_code) values ('22', '100', '299');
    raise exception 'FAIL[T5]: el director ha creado un grupo';
  exception when insufficient_privilege then
    raise notice 'T5 ok: el director no crea grupos (42501)';
  end;

  begin
    insert into public.ffcv_group_matches (group_id, acta_code, round, home_team_name, away_team_name, status)
    values ('c0e60000-0000-4000-8000-000000000001', '7999', 2, 'X', 'Y', 'pendiente');
    raise exception 'FAIL[T5]: el director ha creado un partido del grupo';
  exception when insufficient_privilege then
    raise notice 'T5 ok: el director no crea partidos (42501)';
  end;

  -- El UPDATE sin policy no lanza: no toca ninguna fila. Se afirma el 0 y, abajo, que el
  -- resultado sigue siendo el del superadmin.
  update public.ffcv_group_matches set home_goals = 9
   where group_id = 'c0e60000-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL[T5]: el director ha cambiado % partidos', n; end if;

  begin
    perform public.ffcv_sustituir_clasificacion('c0e60000-0000-4000-8000-000000000001',
      '[{"position":1,"team_code":"9001","team_name":"Infantil A","played":9,"won":9,"drawn":0,"lost":0,"goals_for":99,"goals_against":0,"points":27}]'::jsonb);
    raise exception 'FAIL[T5]: el director ha sustituido la clasificación';
  exception when insufficient_privilege then
    raise notice 'T5 ok: el director no sustituye la clasificación (42501)';
  end;

  begin
    perform public.ffcv_sustituir_sanciones('c0e60000-0000-4000-8000-000000000001', '9001',
      '[{"person_kind":"jugador","person_name":"Otro"}]'::jsonb);
    raise exception 'FAIL[T5]: el director ha sustituido las sanciones';
  exception when insufficient_privilege then
    raise notice 'T5 ok: el director no sustituye las sanciones (42501)';
  end;
end $$;

reset role;
do $$
declare n int; g int;
begin
  select count(*) into n from public.ffcv_group_standings where group_id = 'c0e60000-0000-4000-8000-000000000001';
  if n <> 2 then
    raise exception 'FAIL[T5]: la llamada fallida del director tocó la clasificación (filas=%, esperado 2)', n;
  end if;
  select home_goals into g from public.ffcv_group_matches where acta_code = '7001';
  if g is distinct from 2 then raise exception 'FAIL[T5]: el resultado cambió (local=%)', g; end if;
  select count(*) into n from public.ffcv_group_sanctions
   where group_id = 'c0e60000-0000-4000-8000-000000000001' and team_code = '9001';
  if n <> 2 then
    raise exception 'FAIL[T5]: la llamada fallida del director tocó las sanciones (filas=%, esperado 2)', n;
  end if;
  raise notice 'T5 ok: la clasificación sigue con 2 filas, el resultado con 2-1 y las sanciones con 2';
end $$;

-- ══════════ T6 · nadie borra partidos, ni el superadmin ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e00000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
declare n int;
begin
  delete from public.ffcv_group_matches where acta_code = '7001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL[T6]: el superadmin ha borrado % partidos', n; end if;
  select count(*) into n from public.ffcv_group_matches where acta_code = '7001';
  if n <> 1 then raise exception 'FAIL[T6]: el partido debía seguir ahí (filas=%)', n; end if;
  raise notice 'T6 ok: DELETE de partidos no borra nada (0) y el partido sigue';
end $$;

-- ══════════ T7 · cero filas no borra; sustituir de verdad, sí ══════════
do $$
declare n int; v_nombre text; v_kind text;
begin
  begin
    perform public.ffcv_sustituir_clasificacion('c0e60000-0000-4000-8000-000000000001', '[]'::jsonb);
    raise exception 'FAIL[T7]: una clasificación vacía se ha aceptado';
  exception when invalid_parameter_value then
    raise notice 'T7 ok: clasificación vacía rechazada (22023)';
  end;
  select count(*) into n from public.ffcv_group_standings where group_id = 'c0e60000-0000-4000-8000-000000000001';
  if n <> 2 then raise exception 'FAIL[T7]: la clasificación vacía borró filas (quedan %, esperado 2)', n; end if;

  begin
    perform public.ffcv_sustituir_sanciones('c0e60000-0000-4000-8000-000000000001', '9001', '[]'::jsonb);
    raise exception 'FAIL[T7]: unas sanciones vacías se han aceptado';
  exception when invalid_parameter_value then
    raise notice 'T7 ok: sanciones vacías rechazadas (22023)';
  end;
  select count(*) into n from public.ffcv_group_sanctions
   where group_id = 'c0e60000-0000-4000-8000-000000000001' and team_code = '9001';
  if n <> 2 then raise exception 'FAIL[T7]: las sanciones vacías borraron filas (quedan %, esperado 2)', n; end if;
  raise notice 'T7 ok: y lo que había sigue (clasificación 2, sanciones 2)';

  select public.ffcv_sustituir_clasificacion('c0e60000-0000-4000-8000-000000000001',
    '[{"position":1,"team_code":"9100","team_name":"Rival","played":2,"won":1,"drawn":0,"lost":1,"goals_for":3,"goals_against":2,"points":3}]'::jsonb)
    into n;
  if n <> 1 then raise exception 'FAIL[T7]: debía insertar 1 fila (devolvió %)', n; end if;
  select count(*) into n from public.ffcv_group_standings where group_id = 'c0e60000-0000-4000-8000-000000000001';
  if n <> 1 then raise exception 'FAIL[T7]: quedan % filas; la anterior no se borró entera', n; end if;
  select team_name into v_nombre from public.ffcv_group_standings
   where group_id = 'c0e60000-0000-4000-8000-000000000001' and position = 1;
  if v_nombre is distinct from 'Rival' then
    raise exception 'FAIL[T7]: la fila que queda no es la nueva (%)', v_nombre;
  end if;
  raise notice 'T7 ok: la clasificación pasa de 2 filas a 1, la nueva';

  -- La fila dice 9100, pero el equipo lo pone el parámetro (9001).
  select public.ffcv_sustituir_sanciones('c0e60000-0000-4000-8000-000000000001', '9001',
    '[{"team_code":"9100","person_kind":"delegado","person_name":"Delegado Nuevo"}]'::jsonb) into n;
  if n <> 1 then raise exception 'FAIL[T7]: debía insertar 1 sanción (devolvió %)', n; end if;
  select count(*), max(person_kind) into n, v_kind from public.ffcv_group_sanctions
   where group_id = 'c0e60000-0000-4000-8000-000000000001' and team_code = '9001';
  if n <> 1 or v_kind is distinct from 'delegado' then
    raise exception 'FAIL[T7]: el 9001 debía quedar con 1 sanción, la nueva (filas=%, tipo=%)', n, v_kind;
  end if;
  select count(*) into n from public.ffcv_group_sanctions
   where group_id = 'c0e60000-0000-4000-8000-000000000001' and team_code = '9100';
  if n <> 1 then
    raise exception 'FAIL[T7]: sustituir las del 9001 tocó las del 9100 (filas=%, esperado 1)', n;
  end if;
  raise notice 'T7 ok: las sanciones del 9001 pasan de 2 a 1 y las del 9100 siguen con 1';
end $$;

-- ══════════ T8 · los CHECK y las claves, con el superadmin ══════════
do $$
declare
  v_sql text;
  v_motivo text;
begin
  for v_motivo, v_sql in values
    ('un gol sin el otro',
     $q$insert into public.ffcv_group_matches (group_id, acta_code, round, home_team_name, away_team_name, home_goals, status)
        values ('c0e60000-0000-4000-8000-000000000001', '8001', 2, 'X', 'Y', 1, 'pendiente')$q$),
    ('jugado sin resultado',
     $q$insert into public.ffcv_group_matches (group_id, acta_code, round, home_team_name, away_team_name, status)
        values ('c0e60000-0000-4000-8000-000000000001', '8002', 2, 'X', 'Y', 'jugado')$q$),
    ('jornada 0',
     $q$insert into public.ffcv_group_matches (group_id, acta_code, round, home_team_name, away_team_name, status)
        values ('c0e60000-0000-4000-8000-000000000001', '8003', 0, 'X', 'Y', 'pendiente')$q$),
    ('hora sin fecha',
     $q$insert into public.ffcv_group_matches (group_id, acta_code, round, kickoff_time, home_team_name, away_team_name, status)
        values ('c0e60000-0000-4000-8000-000000000001', '8004', 2, '10:00', 'X', 'Y', 'pendiente')$q$),
    ('estado desconocido',
     $q$insert into public.ffcv_group_matches (group_id, acta_code, round, home_team_name, away_team_name, status)
        values ('c0e60000-0000-4000-8000-000000000001', '8005', 2, 'X', 'Y', 'descansa')$q$),
    ('posición 0',
     $q$insert into public.ffcv_group_standings (group_id, position, team_name, played, won, drawn, lost, goals_for, goals_against, points)
        values ('c0e60000-0000-4000-8000-000000000002', 0, 'X', 0, 0, 0, 0, 0, 0, 0)$q$),
    ('recuento negativo',
     $q$insert into public.ffcv_group_standings (group_id, position, team_name, played, won, drawn, lost, goals_for, goals_against, points)
        values ('c0e60000-0000-4000-8000-000000000002', 5, 'X', -1, 0, 0, 0, 0, 0, 0)$q$),
    ('un sancionado que no es jugador, entrenador ni delegado',
     $q$insert into public.ffcv_group_sanctions (group_id, team_code, person_kind, person_name)
        values ('c0e60000-0000-4000-8000-000000000001', '9001', 'utillero', 'X')$q$),
    ('una sanción de 0 partidos',
     $q$insert into public.ffcv_group_sanctions (group_id, team_code, person_kind, person_name, matches_banned)
        values ('c0e60000-0000-4000-8000-000000000001', '9001', 'jugador', 'X', 0)$q$)
  loop
    begin
      execute v_sql;
      raise exception 'FAIL[T8]: ha entrado %', v_motivo;
    exception when check_violation then
      raise notice 'T8 ok: % rechazado (23514)', v_motivo;
    end;
  end loop;

  for v_motivo, v_sql in values
    ('acta repetida en el grupo',
     $q$insert into public.ffcv_group_matches (group_id, acta_code, round, home_team_name, away_team_name, status)
        values ('c0e60000-0000-4000-8000-000000000001', '7001', 3, 'X', 'Y', 'pendiente')$q$),
    ('posición repetida',
     $q$insert into public.ffcv_group_standings (group_id, position, team_name, played, won, drawn, lost, goals_for, goals_against, points)
        values ('c0e60000-0000-4000-8000-000000000001', 1, 'Otro', 0, 0, 0, 0, 0, 0, 0)$q$),
    ('código de equipo repetido',
     $q$insert into public.ffcv_group_standings (group_id, position, team_code, team_name, played, won, drawn, lost, goals_for, goals_against, points)
        values ('c0e60000-0000-4000-8000-000000000001', 2, '9100', 'Rival bis', 0, 0, 0, 0, 0, 0, 0)$q$)
  loop
    begin
      execute v_sql;
      raise exception 'FAIL[T8]: ha entrado %', v_motivo;
    exception when unique_violation then
      raise notice 'T8 ok: % rechazado (23505)', v_motivo;
    end;
  end loop;

  -- El acta es única DENTRO del grupo: la misma acta en otro grupo entra.
  insert into public.ffcv_group_matches (group_id, acta_code, round, home_team_name, away_team_name, status)
  values ('c0e60000-0000-4000-8000-000000000002', '7001', 2, 'X', 'Y', 'pendiente');

  insert into public.ffcv_group_standings (group_id, position, team_name, played, won, drawn, lost, goals_for, goals_against, points)
  values ('c0e60000-0000-4000-8000-000000000002', 1, 'Sancionado', 1, 0, 0, 1, 0, 3, -3);
  raise notice 'T8 ok: la misma acta en otro grupo entra, y unos puntos negativos también';
end $$;

rollback;
