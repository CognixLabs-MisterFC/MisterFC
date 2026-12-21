-- Competición: el aviso de sanción nueva al cuerpo técnico.
-- Verifica las migraciones 20261140000000 (tipo), 20261141000000 (aviso) y
-- 20261142000000 (el coordinador también recibe el aviso).
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise 'FAIL[...]'; el actor se
-- cambia con `request.jwt.claims`; los avisos los lee `postgres` (la RLS de
-- `notifications` solo deja a cada uno leer los suyos: un «0» leído por el superadmin no
-- afirmaría nada).
--
-- Montaje. Un club con tres equipos y un grupo G (22/100/400):
--   · TA (código 9001, en G) con su staff: principal P, ayudante A, físico F y delegado D,
--     activos; X dejó el equipo (team_staff.left_at) e Y dejó el club (memberships.left_at).
--   · TB (código 9002, en G) con su entrenador B.
--   · TO (código 9001 pero temporada 23: OTRO grupo) con su entrenador O.
--   · C es coordinador del club y está en TA como `coordinador` (el quinto puesto de
--     team_staff desde 20261008): desde 20261142 recibe el aviso como los otros cuatro.
-- Fechas relativas a `current_date`: la ventana de la primera carga es de 7 días.
--
-- Casos:
--   T1. CONTROL POSITIVO: el actor es superadmin; TA tiene 5 activos en team_staff (los
--       cinco puestos, el coordinador incluido); nadie tiene avisos todavía.
--   T2. PRIMERA carga de TA: hace 2 días, hace 7 (el borde), hace 8, hace 30 y sin fecha.
--       Avisan SOLO las de hace 2 y 7 días → 2 × 5 personas × 2 canales = 20 filas, con
--       el tipo, los canales y el payload (equipo, persona, jornada, partidos). Queda la
--       marca de primera carga.
--   T3. SEGUNDA carga de TA: las mismas, una de hace 2 días con OTROS partidos de
--       castigo, una NUEVA de hace 60 días y una SEGUNDA sanción (de ayer) de alguien que
--       ya tenía otra. Avisan las dos nuevas (ya no es la primera carga: la fecha da
--       igual) → +20; la que cambió de castigo, no.
--   T4. Repetir la misma carga no avisa nada. Una sanción que desaparece y vuelve
--       tampoco (la dedupe_key lleva su identidad).
--   T5. PRIMERA carga de TB con una sola sanción antigua: 0 avisos, pero queda la marca.
--   T6. SEGUNDA carga de TB con otra antigua: avisa a B (2 filas) y a NADIE de TA. Y en
--       todo el test, X, Y y O no tienen ni un aviso, y C (coordinador de TA) tiene
--       los mismos que el principal P.
--   T7. UN AVISO FALLIDO NO TUMBA LA CARGA: con `notifications` rota a propósito, la
--       carga guarda sus sanciones y no crea avisos.
--   T8. Permisos: el aviso es SECURITY DEFINER con search_path fijo; authenticated tiene
--       EXECUTE y anon no; un miembro que no es superadmin → 42501 y 0 avisos. La tabla
--       de la marca: RLS activa y sin privilegios para nadie. La carga sigue SECURITY
--       INVOKER, con EXECUTE para authenticated y no para anon.
\ir helpers/auth_users.sql

begin;

select pg_temp.new_test_user('c0e90000-0000-4000-8000-000000000001', 'as-super@test.local', '{"full_name":"Super"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000a1', 'as-p@test.local', '{"full_name":"P"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000a2', 'as-a@test.local', '{"full_name":"A"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000a3', 'as-f@test.local', '{"full_name":"F"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000a4', 'as-d@test.local', '{"full_name":"D"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000a5', 'as-x@test.local', '{"full_name":"X"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000a6', 'as-y@test.local', '{"full_name":"Y"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000b1', 'as-b@test.local', '{"full_name":"B"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000c1', 'as-c@test.local', '{"full_name":"C"}'::jsonb);
select pg_temp.new_test_user('c0e90000-0000-4000-8000-0000000000d1', 'as-o@test.local', '{"full_name":"O"}'::jsonb);
insert into public.platform_admins (profile_id) values ('c0e90000-0000-4000-8000-000000000001');

insert into public.clubs (id, name, slug) values
  ('c0e91000-0000-4000-8000-000000000001', 'Club Aviso', 'club-aviso');
insert into public.categories (id, club_id, name) values
  ('c0e92000-0000-4000-8000-000000000001', 'c0e91000-0000-4000-8000-000000000001', 'Infantil');
insert into public.teams (id, category_id, name, format, color, season,
                          ffcv_team_code, ffcv_season_code, ffcv_competition_code, ffcv_group_code) values
  ('c0e93000-0000-4000-8000-0000000000a0', 'c0e92000-0000-4000-8000-000000000001', 'Infantil A', 'F11', '#10B981', '2026-27', '9001', '22', '100', '400'),
  ('c0e93000-0000-4000-8000-0000000000b0', 'c0e92000-0000-4000-8000-000000000001', 'Infantil B', 'F11', '#10B981', '2026-27', '9002', '22', '100', '400'),
  ('c0e93000-0000-4000-8000-0000000000d0', 'c0e92000-0000-4000-8000-000000000001', 'Infantil A 27', 'F11', '#10B981', '2027-28', '9001', '23', '100', '400');
insert into public.memberships (id, profile_id, club_id, role) values
  ('c0e94000-0000-4000-8000-0000000000a1', 'c0e90000-0000-4000-8000-0000000000a1', 'c0e91000-0000-4000-8000-000000000001', 'entrenador_principal'),
  ('c0e94000-0000-4000-8000-0000000000a2', 'c0e90000-0000-4000-8000-0000000000a2', 'c0e91000-0000-4000-8000-000000000001', 'entrenador_ayudante'),
  ('c0e94000-0000-4000-8000-0000000000a3', 'c0e90000-0000-4000-8000-0000000000a3', 'c0e91000-0000-4000-8000-000000000001', 'entrenador_ayudante'),
  ('c0e94000-0000-4000-8000-0000000000a4', 'c0e90000-0000-4000-8000-0000000000a4', 'c0e91000-0000-4000-8000-000000000001', 'entrenador_ayudante'),
  ('c0e94000-0000-4000-8000-0000000000a5', 'c0e90000-0000-4000-8000-0000000000a5', 'c0e91000-0000-4000-8000-000000000001', 'entrenador_ayudante'),
  ('c0e94000-0000-4000-8000-0000000000a6', 'c0e90000-0000-4000-8000-0000000000a6', 'c0e91000-0000-4000-8000-000000000001', 'entrenador_ayudante'),
  ('c0e94000-0000-4000-8000-0000000000b1', 'c0e90000-0000-4000-8000-0000000000b1', 'c0e91000-0000-4000-8000-000000000001', 'entrenador_principal'),
  ('c0e94000-0000-4000-8000-0000000000c1', 'c0e90000-0000-4000-8000-0000000000c1', 'c0e91000-0000-4000-8000-000000000001', 'coordinador'),
  ('c0e94000-0000-4000-8000-0000000000d1', 'c0e90000-0000-4000-8000-0000000000d1', 'c0e91000-0000-4000-8000-000000000001', 'entrenador_principal');
update public.memberships set left_at = now() where id = 'c0e94000-0000-4000-8000-0000000000a6';
insert into public.team_staff (team_id, membership_id, staff_role, left_at) values
  ('c0e93000-0000-4000-8000-0000000000a0', 'c0e94000-0000-4000-8000-0000000000a1', 'entrenador_principal', null),
  ('c0e93000-0000-4000-8000-0000000000a0', 'c0e94000-0000-4000-8000-0000000000a2', 'entrenador_ayudante', null),
  ('c0e93000-0000-4000-8000-0000000000a0', 'c0e94000-0000-4000-8000-0000000000a3', 'preparador_fisico', null),
  ('c0e93000-0000-4000-8000-0000000000a0', 'c0e94000-0000-4000-8000-0000000000a4', 'delegado', null),
  ('c0e93000-0000-4000-8000-0000000000a0', 'c0e94000-0000-4000-8000-0000000000a5', 'entrenador_ayudante', now()),
  ('c0e93000-0000-4000-8000-0000000000a0', 'c0e94000-0000-4000-8000-0000000000a6', 'entrenador_ayudante', null),
  ('c0e93000-0000-4000-8000-0000000000a0', 'c0e94000-0000-4000-8000-0000000000c1', 'coordinador', null),
  ('c0e93000-0000-4000-8000-0000000000b0', 'c0e94000-0000-4000-8000-0000000000b1', 'entrenador_principal', null),
  ('c0e93000-0000-4000-8000-0000000000d0', 'c0e94000-0000-4000-8000-0000000000d1', 'entrenador_principal', null);
insert into public.ffcv_groups (id, season_code, competition_code, group_code) values
  ('c0e96000-0000-4000-8000-000000000001', '22', '100', '400'),
  ('c0e96000-0000-4000-8000-000000000002', '23', '100', '400');

-- Las sanciones de TA, armadas con fechas relativas a hoy.
create function pg_temp.sanciones_ta(p_extra jsonb default '[]'::jsonb) returns jsonb
language sql as $$
  select jsonb_build_array(
    jsonb_build_object('person_kind','jugador','person_name','Hace Dos','sanctioned_on',current_date - 2,'matches_banned',2,'round',5),
    jsonb_build_object('person_kind','entrenador','person_name','Hace Siete','sanctioned_on',current_date - 7,'matches_banned',1),
    jsonb_build_object('person_kind','jugador','person_name','Hace Ocho','sanctioned_on',current_date - 8,'matches_banned',1),
    jsonb_build_object('person_kind','delegado','person_name','Hace Treinta','sanctioned_on',current_date - 30),
    jsonb_build_object('person_kind','jugador','person_name','Sin Fecha')
  ) || p_extra
$$;

-- Avisos de sanción de una persona (o de todos con null), leídos como postgres.
create function pg_temp.avisos(p_user uuid default null, p_persona text default null) returns int
language sql as $$
  select count(*)::int from public.notifications
   where type = 'ffcv_sanction_new'
     and (p_user is null or user_id = p_user)
     and (p_persona is null or payload->>'person_name' = p_persona)
$$;

-- ══════════ T1 · CONTROL POSITIVO ══════════
do $$
declare n int;
begin
  select count(*) into n from public.team_staff ts join public.memberships m on m.id = ts.membership_id
   where ts.team_id = 'c0e93000-0000-4000-8000-0000000000a0' and ts.left_at is null and m.left_at is null;
  if n <> 5 then raise exception 'FAIL[T1]: TA debía tener 5 en team_staff activos, el coordinador incluido (tiene %)', n; end if;
  if pg_temp.avisos() <> 0 then raise exception 'FAIL[T1]: no debía haber avisos de partida'; end if;
end $$;

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e90000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
begin
  if public.is_superadmin() is not true then
    raise exception 'FAIL[T1]: el actor no es superadmin; el resto no mide nada';
  end if;
  raise notice 'T1 ok: superadmin, 5 activos en team_staff de TA (los cinco puestos) y ningún aviso';
end $$;

-- ══════════ T2 · primera carga de TA ══════════
do $$
declare n int;
begin
  select public.ffcv_sustituir_sanciones('c0e96000-0000-4000-8000-000000000001', '9001', pg_temp.sanciones_ta()) into n;
  if n <> 5 then raise exception 'FAIL[T2]: debían entrar 5 sanciones (devolvió %)', n; end if;
end $$;

reset role;

do $$
declare n int; p jsonb;
begin
  if pg_temp.avisos() <> 20 then
    raise exception 'FAIL[T2]: la primera carga debía crear 20 avisos (hay %)', pg_temp.avisos();
  end if;
  if pg_temp.avisos(null, 'Hace Dos') <> 10 or pg_temp.avisos(null, 'Hace Siete') <> 10 then
    raise exception 'FAIL[T2]: «Hace Dos» y «Hace Siete» debían tener 10 avisos cada una';
  end if;
  if pg_temp.avisos(null, 'Hace Ocho') + pg_temp.avisos(null, 'Hace Treinta') + pg_temp.avisos(null, 'Sin Fecha') <> 0 then
    raise exception 'FAIL[T2]: las de hace 8 días o más, y la sin fecha, no debían avisar en la primera carga';
  end if;
  select count(*) into n from public.notifications
   where type = 'ffcv_sanction_new' and user_id = 'c0e90000-0000-4000-8000-0000000000a4';
  if n <> 4 then raise exception 'FAIL[T2]: el delegado D debía tener 4 avisos (tiene %)', n; end if;
  if pg_temp.avisos('c0e90000-0000-4000-8000-0000000000c1') <> 4 then
    raise exception 'FAIL[T2]: el coordinador C debía tener 4 avisos (tiene %)', pg_temp.avisos('c0e90000-0000-4000-8000-0000000000c1');
  end if;
  select count(*) into n from public.notifications
   where type = 'ffcv_sanction_new' and channel = 'push' and status = 'pending';
  if n <> 10 then raise exception 'FAIL[T2]: debía haber 10 push pendientes (hay %)', n; end if;
  select payload into p from public.notifications
   where type = 'ffcv_sanction_new' and channel = 'in_app'
     and user_id = 'c0e90000-0000-4000-8000-0000000000a1' and payload->>'person_name' = 'Hace Dos';
  if p->>'team_id' is distinct from 'c0e93000-0000-4000-8000-0000000000a0'
     or p->>'team_name' is distinct from 'Infantil A'
     or p->>'person_kind' is distinct from 'jugador'
     or (p->>'round')::int is distinct from 5
     or (p->>'matches_banned')::int is distinct from 2
     or (p->>'sanctioned_on')::date is distinct from current_date - 2 then
    raise exception 'FAIL[T2]: payload inesperado: %', p;
  end if;
  select count(*) into n from public.ffcv_group_sanction_loads
   where group_id = 'c0e96000-0000-4000-8000-000000000001' and team_code = '9001';
  if n <> 1 then raise exception 'FAIL[T2]: debía quedar la marca de primera carga de 9001'; end if;
  raise notice 'T2 ok: la primera carga avisa solo de las de los últimos 7 días (20 filas, el coordinador incluido) y deja la marca';
end $$;

-- ══════════ T3 · segunda carga de TA ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e90000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
begin
  perform public.ffcv_sustituir_sanciones('c0e96000-0000-4000-8000-000000000001', '9001',
    jsonb_set(pg_temp.sanciones_ta(), '{0,matches_banned}', '3')
    || jsonb_build_array(
         jsonb_build_object('person_kind','jugador','person_name','Nueva Vieja','sanctioned_on',current_date - 60),
         jsonb_build_object('person_kind','delegado','person_name','Hace Treinta','sanctioned_on',current_date - 1)));
end $$;

reset role;

do $$
begin
  if pg_temp.avisos(null, 'Hace Treinta') <> 10 then
    raise exception 'FAIL[T3]: la segunda sanción de «Hace Treinta» debía avisar (hay %)', pg_temp.avisos(null, 'Hace Treinta');
  end if;
  if pg_temp.avisos(null, 'Nueva Vieja') <> 10 then
    raise exception 'FAIL[T3]: la sanción nueva debía avisar a los 5 por los 2 canales (hay %)', pg_temp.avisos(null, 'Nueva Vieja');
  end if;
  if pg_temp.avisos(null, 'Hace Dos') <> 10 then
    raise exception 'FAIL[T3]: cambiar el castigo de «Hace Dos» no debía avisar otra vez (hay %)', pg_temp.avisos(null, 'Hace Dos');
  end if;
  if pg_temp.avisos() <> 40 then raise exception 'FAIL[T3]: debía haber 40 avisos (hay %)', pg_temp.avisos(); end if;
  raise notice 'T3 ok: la segunda carga avisa de las nuevas (también la 2.ª de una misma persona), sean de cuando sean';
end $$;

-- ══════════ T4 · repetir, y desaparecer y volver ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e90000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
begin
  perform public.ffcv_sustituir_sanciones('c0e96000-0000-4000-8000-000000000001', '9001',
    pg_temp.sanciones_ta() || jsonb_build_array(jsonb_build_object('person_kind','jugador','person_name','Nueva Vieja','sanctioned_on',current_date - 60)));
  -- «Hace Dos» desaparece…
  perform public.ffcv_sustituir_sanciones('c0e96000-0000-4000-8000-000000000001', '9001',
    pg_temp.sanciones_ta() - 0);
  -- …y vuelve.
  perform public.ffcv_sustituir_sanciones('c0e96000-0000-4000-8000-000000000001', '9001',
    pg_temp.sanciones_ta());
end $$;

reset role;

do $$
declare n int;
begin
  select count(*) into n from public.ffcv_group_sanctions
   where group_id = 'c0e96000-0000-4000-8000-000000000001' and team_code = '9001' and person_name = 'Hace Dos';
  if n <> 1 then raise exception 'FAIL[T4]: «Hace Dos» debía haber vuelto (hay %)', n; end if;
  if pg_temp.avisos() <> 40 then
    raise exception 'FAIL[T4]: repetir o recuperar una sanción no debía avisar (hay %, eran 40)', pg_temp.avisos();
  end if;
  raise notice 'T4 ok: repetir la carga no avisa, ni una sanción que desaparece y vuelve';
end $$;

-- ══════════ T5 · primera carga de TB, solo antigua ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e90000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
begin
  perform public.ffcv_sustituir_sanciones('c0e96000-0000-4000-8000-000000000001', '9002',
    jsonb_build_array(jsonb_build_object('person_kind','jugador','person_name','B Antigua','sanctioned_on',current_date - 30)));
end $$;

reset role;

do $$
declare n int;
begin
  if pg_temp.avisos('c0e90000-0000-4000-8000-0000000000b1') <> 0 then
    raise exception 'FAIL[T5]: una primera carga solo con antiguas no debía avisar';
  end if;
  select count(*) into n from public.ffcv_group_sanction_loads
   where group_id = 'c0e96000-0000-4000-8000-000000000001' and team_code = '9002';
  if n <> 1 then raise exception 'FAIL[T5]: debía quedar la marca de 9002 aunque no avisara'; end if;
  raise notice 'T5 ok: primera carga de TB sin avisos y con su marca';
end $$;

-- ══════════ T6 · segunda carga de TB: solo su staff ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e90000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
begin
  perform public.ffcv_sustituir_sanciones('c0e96000-0000-4000-8000-000000000001', '9002',
    jsonb_build_array(
      jsonb_build_object('person_kind','jugador','person_name','B Antigua','sanctioned_on',current_date - 30),
      jsonb_build_object('person_kind','jugador','person_name','B Otra','sanctioned_on',current_date - 40)));
end $$;

reset role;

do $$
begin
  if pg_temp.avisos('c0e90000-0000-4000-8000-0000000000b1', 'B Otra') <> 2 then
    raise exception 'FAIL[T6]: B debía recibir «B Otra» por los 2 canales';
  end if;
  if pg_temp.avisos() <> 42 then
    raise exception 'FAIL[T6]: solo B debía recibir el aviso de TB (hay %, eran 40 + 2)', pg_temp.avisos();
  end if;
  if pg_temp.avisos('c0e90000-0000-4000-8000-0000000000a5') + pg_temp.avisos('c0e90000-0000-4000-8000-0000000000a6')
     + pg_temp.avisos('c0e90000-0000-4000-8000-0000000000d1') <> 0 then
    raise exception 'FAIL[T6]: X (dejó el equipo), Y (dejó el club) y O (otra temporada) no debían recibir nada';
  end if;
  if pg_temp.avisos('c0e90000-0000-4000-8000-0000000000c1') <> 8
     or pg_temp.avisos('c0e90000-0000-4000-8000-0000000000a1') <> 8 then
    raise exception 'FAIL[T6]: el coordinador C y el principal P debían tener 8 avisos cada uno (C %, P %)',
      pg_temp.avisos('c0e90000-0000-4000-8000-0000000000c1'), pg_temp.avisos('c0e90000-0000-4000-8000-0000000000a1');
  end if;
  raise notice 'T6 ok: el aviso de TB llega solo a B; X, Y y O sin avisos; el coordinador C, como P';
end $$;

-- ══════════ T7 · un aviso fallido no tumba la carga ══════════
alter table public.notifications add constraint t7_rompe check (false) not valid;

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e90000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
declare n int;
begin
  select public.ffcv_sustituir_sanciones('c0e96000-0000-4000-8000-000000000001', '9001',
    pg_temp.sanciones_ta(jsonb_build_array(jsonb_build_object('person_kind','jugador','person_name','Tras Fallo')))) into n;
  if n <> 6 then raise exception 'FAIL[T7]: la carga debía guardar 6 sanciones aunque el aviso fallara (devolvió %)', n; end if;
end $$;

reset role;
alter table public.notifications drop constraint t7_rompe;

do $$
declare n int;
begin
  select count(*) into n from public.ffcv_group_sanctions
   where group_id = 'c0e96000-0000-4000-8000-000000000001' and team_code = '9001' and person_name = 'Tras Fallo';
  if n <> 1 then raise exception 'FAIL[T7]: «Tras Fallo» debía haberse guardado'; end if;
  if pg_temp.avisos(null, 'Tras Fallo') <> 0 then raise exception 'FAIL[T7]: con el aviso roto no debía haber avisos'; end if;
  raise notice 'T7 ok: con el aviso roto la carga guarda sus sanciones';
end $$;

-- ══════════ T8 · permisos ══════════
do $$
declare
  f regprocedure := 'public.ffcv_avisar_sanciones_nuevas(uuid,text,jsonb)'::regprocedure;
  c regprocedure := 'public.ffcv_sustituir_sanciones(uuid,text,jsonb)'::regprocedure;
begin
  if not (select prosecdef from pg_proc where oid = f) then
    raise exception 'FAIL[T8]: el aviso debía ser SECURITY DEFINER';
  end if;
  if not exists (select 1 from pg_proc where oid = f and 'search_path=public, pg_temp' = any(proconfig)) then
    raise exception 'FAIL[T8]: el aviso debía fijar search_path';
  end if;
  if not has_function_privilege('authenticated', f, 'EXECUTE') then
    raise exception 'FAIL[T8]: authenticated debía tener EXECUTE en el aviso';
  end if;
  if has_function_privilege('anon', f, 'EXECUTE') then
    raise exception 'FAIL[T8]: anon no debía tener EXECUTE en el aviso';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.ffcv_group_sanction_loads'::regclass) then
    raise exception 'FAIL[T8]: la marca debía tener RLS activa';
  end if;
  if has_table_privilege('authenticated', 'public.ffcv_group_sanction_loads', 'SELECT')
     or has_table_privilege('authenticated', 'public.ffcv_group_sanction_loads', 'INSERT')
     or has_table_privilege('anon', 'public.ffcv_group_sanction_loads', 'SELECT') then
    raise exception 'FAIL[T8]: nadie debía tener privilegios sobre la marca';
  end if;
  if (select prosecdef from pg_proc where oid = c) then
    raise exception 'FAIL[T8]: la carga debía seguir SECURITY INVOKER';
  end if;
  if not has_function_privilege('authenticated', c, 'EXECUTE') or has_function_privilege('anon', c, 'EXECUTE') then
    raise exception 'FAIL[T8]: la carga debía seguir con EXECUTE para authenticated y no para anon';
  end if;
  raise notice 'T8 ok: el aviso es DEFINER con search_path, EXECUTE solo authenticated; la marca cerrada; la carga igual';
end $$;

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e90000-0000-4000-8000-0000000000a1","role":"authenticated"}';

do $$
begin
  begin
    perform public.ffcv_avisar_sanciones_nuevas('c0e96000-0000-4000-8000-000000000001', '9001', '[]'::jsonb);
    raise exception 'FAIL[T8]: un entrenador no superadmin no debía poder avisar';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

do $$
begin
  if pg_temp.avisos() <> 42 then
    raise exception 'FAIL[T8]: la llamada rechazada no debía crear avisos (hay %)', pg_temp.avisos();
  end if;
  raise notice 'T8 ok: un no superadmin → 42501 y ningún aviso';
end $$;

rollback;
