-- 10-12-2026 · La dirección del club ve el email de entrada de su cuerpo técnico.
-- Migración 20261130000000_direccion_lee_email_de_entrada_del_staff.sql.
--
-- Decisión de Jose: el email de ENTRADA (auth.users), con una función que solo se
-- lo da a la dirección DE ESE CLUB.
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise exception 'FAIL[...]';
-- la función con set local role authenticated + request.jwt.claims.
--
-- Setup: club A con admin, director, coordinador, principal, una familia (rol
-- 'jugador') y un ayudante que YA SE FUE. Club B con su admin y su entrenador.
--
--   E1. admin de A → exactamente los 4 vivos del cuerpo técnico de A, cada uno con
--       SU correo de entrada.
--   E2. director de A → el mismo conjunto.
--   N1. nunca la familia, nunca el que se fue, nunca nadie de B (dentro de E1/E2:
--       el conjunto es EXACTO).
--   F1. coordinador de A → forbidden.
--   F2. entrenador principal de A → forbidden.
--   F3. la familia de A → forbidden.
--   F4. admin de B pregunta por A → forbidden.
--   F5. sin sesión → not_authenticated.
--   F6. el «forbidden» es ESE error y no cualquier fallo: el admin de B, por SU
--       club, sí recibe filas (control positivo de F4).
\ir helpers/auth_users.sql

begin;

insert into public.clubs (id, name, slug) values
  ('c5e00000-0000-4000-8000-00000000000a', 'Club A csle', 'club-a-csle'),
  ('c5e00000-0000-4000-8000-00000000000b', 'Club B csle', 'club-b-csle');

select pg_temp.new_test_user('c5ea0000-0000-4000-8000-000000000001', 'csle-admin@test.local',    '{}'::jsonb);
select pg_temp.new_test_user('c5ea0000-0000-4000-8000-000000000002', 'csle-director@test.local', '{}'::jsonb);
select pg_temp.new_test_user('c5ea0000-0000-4000-8000-000000000003', 'csle-coord@test.local',    '{}'::jsonb);
select pg_temp.new_test_user('c5ea0000-0000-4000-8000-000000000004', 'csle-principal@test.local','{}'::jsonb);
select pg_temp.new_test_user('c5ea0000-0000-4000-8000-000000000005', 'csle-familia@test.local',  '{}'::jsonb);
select pg_temp.new_test_user('c5ea0000-0000-4000-8000-000000000006', 'csle-sefue@test.local',    '{}'::jsonb);
select pg_temp.new_test_user('c5eb0000-0000-4000-8000-000000000001', 'csle-admin-b@test.local',  '{}'::jsonb);
select pg_temp.new_test_user('c5eb0000-0000-4000-8000-000000000002', 'csle-coach-b@test.local',  '{}'::jsonb);

insert into public.profiles (id, full_name) values
  ('c5ea0000-0000-4000-8000-000000000001', 'Admin A'),
  ('c5ea0000-0000-4000-8000-000000000002', 'Director A'),
  ('c5ea0000-0000-4000-8000-000000000003', 'Coord A'),
  ('c5ea0000-0000-4000-8000-000000000004', 'Principal A'),
  ('c5ea0000-0000-4000-8000-000000000005', 'Familia A'),
  ('c5ea0000-0000-4000-8000-000000000006', 'Se Fue A'),
  ('c5eb0000-0000-4000-8000-000000000001', 'Admin B'),
  ('c5eb0000-0000-4000-8000-000000000002', 'Coach B')
on conflict (id) do update set full_name = excluded.full_name;

insert into public.memberships (id, profile_id, club_id, role, left_at) values
  ('c5e1a000-0000-4000-8000-000000000001', 'c5ea0000-0000-4000-8000-000000000001', 'c5e00000-0000-4000-8000-00000000000a', 'admin_club', null),
  ('c5e1a000-0000-4000-8000-000000000002', 'c5ea0000-0000-4000-8000-000000000002', 'c5e00000-0000-4000-8000-00000000000a', 'director', null),
  ('c5e1a000-0000-4000-8000-000000000003', 'c5ea0000-0000-4000-8000-000000000003', 'c5e00000-0000-4000-8000-00000000000a', 'coordinador', null),
  ('c5e1a000-0000-4000-8000-000000000004', 'c5ea0000-0000-4000-8000-000000000004', 'c5e00000-0000-4000-8000-00000000000a', 'entrenador_principal', null),
  ('c5e1a000-0000-4000-8000-000000000005', 'c5ea0000-0000-4000-8000-000000000005', 'c5e00000-0000-4000-8000-00000000000a', 'jugador', null),
  ('c5e1a000-0000-4000-8000-000000000006', 'c5ea0000-0000-4000-8000-000000000006', 'c5e00000-0000-4000-8000-00000000000a', 'entrenador_ayudante', '2026-01-31'),
  ('c5e1b000-0000-4000-8000-000000000001', 'c5eb0000-0000-4000-8000-000000000001', 'c5e00000-0000-4000-8000-00000000000b', 'admin_club', null),
  ('c5e1b000-0000-4000-8000-000000000002', 'c5eb0000-0000-4000-8000-000000000002', 'c5e00000-0000-4000-8000-00000000000b', 'entrenador_principal', null);

-- Lo que la dirección de A tiene que ver: exactamente esto (membership, correo).
create temp table esperado_a (membership_id uuid, email text) on commit drop;
insert into esperado_a values
  ('c5e1a000-0000-4000-8000-000000000001', 'csle-admin@test.local'),
  ('c5e1a000-0000-4000-8000-000000000002', 'csle-director@test.local'),
  ('c5e1a000-0000-4000-8000-000000000003', 'csle-coord@test.local'),
  ('c5e1a000-0000-4000-8000-000000000004', 'csle-principal@test.local');
grant select on esperado_a to authenticated;

set local role authenticated;

-- ── E1 + N1. admin de A ──────────────────────────────────────────────────────
set local "request.jwt.claims" = '{"sub":"c5ea0000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare n_total int; n_dif int;
begin
  select count(*) into n_total
    from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000a');
  -- Ancla positiva: si no sale nada, los asertos de ausencia no dirían nada.
  if n_total <> 4 then
    raise exception 'FAIL[E1]: el admin de A esperaba 4 filas (el cuerpo técnico vivo), salieron %', n_total;
  end if;
  select count(*) into n_dif from (
    (select membership_id, email from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000a')
     except select membership_id, email from esperado_a)
    union all
    (select membership_id, email from esperado_a
     except select membership_id, email from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000a'))
  ) d;
  if n_dif <> 0 then
    raise exception 'FAIL[E1/N1]: el conjunto del admin de A no es exactamente el cuerpo técnico vivo de A (% diferencias)', n_dif;
  end if;
end $$;

-- ── E2 + N1. director de A ───────────────────────────────────────────────────
set local "request.jwt.claims" = '{"sub":"c5ea0000-0000-4000-8000-000000000002","role":"authenticated"}';
do $$
declare n_total int; n_dif int;
begin
  select count(*) into n_total
    from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000a');
  if n_total <> 4 then
    raise exception 'FAIL[E2]: el director de A esperaba 4 filas, salieron %', n_total;
  end if;
  select count(*) into n_dif from (
    (select membership_id, email from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000a')
     except select membership_id, email from esperado_a)
    union all
    (select membership_id, email from esperado_a
     except select membership_id, email from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000a'))
  ) d;
  if n_dif <> 0 then
    raise exception 'FAIL[E2/N1]: el conjunto del director de A no es exactamente el de A (% diferencias)', n_dif;
  end if;
end $$;

-- ── F1..F4. quien no es la dirección de A → forbidden (ESE error) ────────────
do $$
declare
  c record;
  v_err text;
  n int;
begin
  for c in
    select * from (values
      ('F1', 'c5ea0000-0000-4000-8000-000000000003', 'coordinador de A'),
      ('F2', 'c5ea0000-0000-4000-8000-000000000004', 'principal de A'),
      ('F3', 'c5ea0000-0000-4000-8000-000000000005', 'familia de A'),
      ('F4', 'c5eb0000-0000-4000-8000-000000000001', 'admin de B')
    ) as v(caso, sub, quien)
  loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', c.sub, 'role', 'authenticated')::text, true);
    v_err := null;
    begin
      select count(*) into n
        from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000a');
    exception when others then v_err := sqlerrm;
    end;
    if v_err is distinct from 'forbidden' then
      raise exception 'FAIL[%]: el % debía recibir forbidden y recibió %', c.caso, c.quien,
        coalesce(v_err, format('%s filas', n));
    end if;
  end loop;
end $$;

-- ── F6. control positivo de F4: el admin de B, por SU club, sí ve a los suyos ─
set local "request.jwt.claims" = '{"sub":"c5eb0000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n
    from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000b');
  if n <> 2 then
    raise exception 'FAIL[F6]: el admin de B por su club esperaba 2 filas, salieron %', n;
  end if;
end $$;

-- ── F5. sin sesión ───────────────────────────────────────────────────────────
set local "request.jwt.claims" = '{"role":"anon"}';
do $$
declare v_err text; n int;
begin
  begin
    select count(*) into n
      from public.club_staff_login_emails('c5e00000-0000-4000-8000-00000000000a');
  exception when others then v_err := sqlerrm;
  end;
  if v_err is distinct from 'not_authenticated' then
    raise exception 'FAIL[F5]: sin sesión debía ser not_authenticated y fue %', coalesce(v_err, 'sin error');
  end if;
end $$;

reset role;
rollback;
