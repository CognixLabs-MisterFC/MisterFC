-- Competición: guardar un partido del grupo y emparejar los provisionales.
-- Verifica la migración 20261138000000_competicion_guardar_partido.sql.
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise 'FAIL[...]'; el actor se
-- cambia con `request.jwt.claims`; lo que NO debía cambiar lo lee `postgres`.
--
-- Montaje. Club A con un equipo (código 9001) en el grupo G (22/100/200). G2 (22/100/201)
-- es otro grupo. Partidos que ya hay, todos metidos por el superadmin:
--   G · P1  PROVISIONAL-J1-1  J1  [9001] Infantil A        – C.F. Malvarrosa 'A'
--   G · P2  PROVISIONAL-J1-2  J1  At. del Turia C.F. 'C'   – Deportivo La Rambleta C.F. 'C'
--   G · P3  PROVISIONAL-J2-1  J2  Rival Dos                – [9001] Infantil A
--   G · R1  7001 (acta REAL)  J3  Equipo X                 – Equipo Y
--   G · D1  PROVISIONAL-J4-1  J4  Doble L                  – Doble V
--   G · D2  PROVISIONAL-J4-2  J4  Doble L                  – Doble V     (D1 y D2: repetidos)
--   G · P5  PROVISIONAL-J6-1  J6  Solo L                   – Solo V
--   G2· Q1  PROVISIONAL-J1-1  J1  Mismo Local              – Mismo Visitante
--   G2· Q2  9999 (acta REAL)  J1  Otro L                   – Otro V
--
-- Casos:
--   T1. CONTROL POSITIVO: el actor es superadmin y el montaje está (G: 7 partidos, G2: 2).
--   T2. Por NOMBRE NORMALIZADO: acta 8002, J1, el local trae código (P2 no) y los nombres
--       vienen en mayúsculas, con tilde y con espacios de más → 'por_jornada'. Es P2 (mismo
--       id) con el acta 8002, el código y los goles nuevos; G sigue con 7.
--   T3. Por CÓDIGO: acta 8001, J1, local [9001] con OTRO nombre → 'por_jornada' sobre P1.
--   T4. Por ACTA: 8001 otra vez, con otro resultado → 'por_acta'; G sigue con 7.
--   T5. Dos códigos distintos son dos equipos aunque se llamen igual: J2, Rival Dos –
--       [9002] Infantil A → 'creado'; P3 sigue provisional.
--   T6. Solo los PROVISIONAL-: acta 7002, J3, Equipo X – Equipo Y → 'creado'; R1 sigue
--       con el 7001.
--   T7. Jornada y lado cuentan: P3 en la J5 → 'creado'; P3 con local y visitante
--       cambiados → 'creado'. Y el ancla: P3 tal cual → 'por_jornada', así que los dos
--       'creado' no eran porque P3 no emparejase con nada.
--   T8. Dentro del GRUPO, en los dos pasos: en G, los equipos de Q1 (que es de G2) →
--       'creado' y Q1 no cambia; en G, el acta 9999 (la de Q2, de G2) → 'creado' y Q2 no
--       cambia.
--   T9. Dos provisionales emparejan (D1 y D2) → 21000; los dos siguen provisionales y G no
--       crece.
--   T10. El director de A, que LEE G, no guarda: con los equipos de P5 → 42501. Sin la
--       comprobación, el paso 2 encontraría P5 (lo lee), la RLS dejaría su UPDATE en 0 filas
--       y la función diría 'por_jornada' sin haber escrito nada. P5 sigue provisional.
\ir helpers/auth_users.sql

begin;

select pg_temp.new_test_user('c0e70000-0000-4000-8000-000000000001', 'gp-super@test.local', '{"full_name":"Super"}'::jsonb);
select pg_temp.new_test_user('c0e70000-0000-4000-8000-000000000002', 'gp-dir-a@test.local', '{"full_name":"Dir A"}'::jsonb);

insert into public.platform_admins (profile_id) values ('c0e70000-0000-4000-8000-000000000001');

insert into public.clubs (id, name, slug) values
  ('c0e71000-0000-4000-8000-0000000000a0', 'Club GP A', 'club-gp-a');
insert into public.memberships (id, profile_id, club_id, role) values
  ('c0e72000-0000-4000-8000-000000000002', 'c0e70000-0000-4000-8000-000000000002', 'c0e71000-0000-4000-8000-0000000000a0', 'director');
insert into public.categories (id, club_id, name) values
  ('c0e73000-0000-4000-8000-0000000000a0', 'c0e71000-0000-4000-8000-0000000000a0', 'Infantil');
insert into public.teams (id, category_id, name, format, color, season,
                          ffcv_team_code, ffcv_season_code, ffcv_competition_code, ffcv_group_code) values
  ('c0e74000-0000-4000-8000-0000000000a0', 'c0e73000-0000-4000-8000-0000000000a0', 'Infantil A', 'F11', '#10B981', '2026-27', '9001', '22', '100', '200');

-- ══════════ T1 · CONTROL POSITIVO: el superadmin monta los grupos y los partidos ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e70000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
declare n int;
begin
  if public.is_superadmin() is not true then
    raise exception 'FAIL[T1]: el actor no es superadmin; el resto no mide nada';
  end if;

  insert into public.ffcv_groups (id, season_code, competition_code, group_code) values
    ('c0e76000-0000-4000-8000-000000000001', '22', '100', '200'),
    ('c0e76000-0000-4000-8000-000000000002', '22', '100', '201');

  insert into public.ffcv_group_matches (id, group_id, acta_code, round, match_date,
      home_team_code, home_team_name, away_team_code, away_team_name, home_goals, away_goals, status)
  values
    ('c0e77000-0000-4000-8000-000000000001', 'c0e76000-0000-4000-8000-000000000001', 'PROVISIONAL-J1-1', 1, '2026-10-17',
     '9001', 'Infantil A', null, 'C.F. Malvarrosa ''A''', 2, 1, 'jugado'),
    ('c0e77000-0000-4000-8000-000000000002', 'c0e76000-0000-4000-8000-000000000001', 'PROVISIONAL-J1-2', 1, '2026-11-11',
     null, 'At. del Turia C.F. ''C''', null, 'Deportivo La Rambleta C.F. ''C''', 2, 2, 'jugado'),
    ('c0e77000-0000-4000-8000-000000000003', 'c0e76000-0000-4000-8000-000000000001', 'PROVISIONAL-J2-1', 2, '2026-10-24',
     null, 'Rival Dos', '9001', 'Infantil A', 0, 3, 'jugado'),
    ('c0e77000-0000-4000-8000-000000000004', 'c0e76000-0000-4000-8000-000000000001', '7001', 3, '2026-10-31',
     null, 'Equipo X', null, 'Equipo Y', 1, 0, 'jugado'),
    ('c0e77000-0000-4000-8000-000000000005', 'c0e76000-0000-4000-8000-000000000001', 'PROVISIONAL-J4-1', 4, '2026-11-07',
     null, 'Doble L', null, 'Doble V', 1, 1, 'jugado'),
    ('c0e77000-0000-4000-8000-000000000006', 'c0e76000-0000-4000-8000-000000000001', 'PROVISIONAL-J4-2', 4, '2026-11-07',
     null, 'Doble L', null, 'Doble V', 1, 1, 'jugado'),
    ('c0e77000-0000-4000-8000-000000000008', 'c0e76000-0000-4000-8000-000000000001', 'PROVISIONAL-J6-1', 6, '2026-11-21',
     null, 'Solo L', null, 'Solo V', 1, 0, 'jugado'),
    ('c0e77000-0000-4000-8000-000000000007', 'c0e76000-0000-4000-8000-000000000002', 'PROVISIONAL-J1-1', 1, '2026-10-17',
     null, 'Mismo Local', null, 'Mismo Visitante', 0, 0, 'jugado'),
    ('c0e77000-0000-4000-8000-000000000009', 'c0e76000-0000-4000-8000-000000000002', '9999', 1, '2026-10-17',
     null, 'Otro L', null, 'Otro V', 0, 0, 'jugado');
  get diagnostics n = row_count;
  if n <> 9 then raise exception 'FAIL[T1]: debían entrar 9 partidos (filas=%)', n; end if;

  select count(*) into n from public.ffcv_group_matches where group_id = 'c0e76000-0000-4000-8000-000000000001';
  if n <> 7 then raise exception 'FAIL[T1]: G debía tener 7 partidos (tiene %)', n; end if;
  raise notice 'T1 ok: superadmin; G con 7 partidos y G2 con 2';
end $$;

-- ══════════ T2 · por nombre normalizado ══════════
do $$
declare r text; m public.ffcv_group_matches; n int;
begin
  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8002', 1, '2026-11-11', '18:30',
         '9100', '  AT.  DEL  TÚRIA C.F. ''C'' ', null, 'deportivo la rambleta c.f. ''c''', 3, 2, 'jugado');
  if r is distinct from 'por_jornada' then raise exception 'FAIL[T2]: debía emparejar por jornada (devolvió %)', r; end if;

  select * into m from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000002';
  if m.acta_code <> '8002' or m.home_team_code is distinct from '9100' or m.home_goals <> 3
     or m.away_goals <> 2 or m.kickoff_time is distinct from '18:30'::time then
    raise exception 'FAIL[T2]: P2 no quedó con el acta, el código y el resultado nuevos (%)', row_to_json(m);
  end if;
  select count(*) into n from public.ffcv_group_matches where group_id = 'c0e76000-0000-4000-8000-000000000001';
  if n <> 7 then raise exception 'FAIL[T2]: G debía seguir con 7 (tiene %)', n; end if;
  raise notice 'T2 ok: mayúsculas, tilde y espacios de más emparejan; P2 lleva el acta 8002';
end $$;

-- ══════════ T3 · por código ══════════
do $$
declare r text; m public.ffcv_group_matches;
begin
  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8001', 1, '2026-10-17', null,
         '9001', 'U.D. Otro Nombre', null, 'C.F. MALVARROSA ''A''', 2, 1, 'jugado');
  if r is distinct from 'por_jornada' then raise exception 'FAIL[T3]: debía emparejar por código (devolvió %)', r; end if;
  select * into m from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000001';
  if m.acta_code <> '8001' or m.home_team_name <> 'U.D. Otro Nombre' then
    raise exception 'FAIL[T3]: P1 no quedó con el acta 8001 y el nombre que trae (%)', row_to_json(m);
  end if;
  raise notice 'T3 ok: el código 9001 empareja aunque el nombre sea otro';
end $$;

-- ══════════ T4 · por acta ══════════
do $$
declare r text; m public.ffcv_group_matches; n int;
begin
  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8001', 1, '2026-10-17', null,
         '9001', 'U.D. Otro Nombre', null, 'C.F. MALVARROSA ''A''', 4, 1, 'jugado');
  if r is distinct from 'por_acta' then raise exception 'FAIL[T4]: debía encontrarlo por acta (devolvió %)', r; end if;
  select * into m from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000001';
  if m.home_goals <> 4 then raise exception 'FAIL[T4]: el resultado no se actualizó (%)', row_to_json(m); end if;
  select count(*) into n from public.ffcv_group_matches where group_id = 'c0e76000-0000-4000-8000-000000000001';
  if n <> 7 then raise exception 'FAIL[T4]: G debía seguir con 7 (tiene %)', n; end if;
  raise notice 'T4 ok: la misma acta actualiza y no crea';
end $$;

-- ══════════ T5 · dos códigos distintos son dos equipos ══════════
do $$
declare r text; a text;
begin
  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8005', 2, '2026-10-24', null,
         null, 'Rival Dos', '9002', 'Infantil A', 0, 3, 'jugado');
  if r is distinct from 'creado' then raise exception 'FAIL[T5]: con otro código debía crear (devolvió %)', r; end if;
  select acta_code into a from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000003';
  if a <> 'PROVISIONAL-J2-1' then raise exception 'FAIL[T5]: P3 no debía cambiar (acta %)', a; end if;
  raise notice 'T5 ok: [9002] Infantil A no es [9001] Infantil A';
end $$;

-- ══════════ T6 · solo los provisionales se emparejan por jornada ══════════
do $$
declare r text; a text;
begin
  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '7002', 3, '2026-10-31', null,
         null, 'Equipo X', null, 'Equipo Y', 1, 0, 'jugado');
  if r is distinct from 'creado' then raise exception 'FAIL[T6]: un acta real no se empareja (devolvió %)', r; end if;
  select acta_code into a from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000004';
  if a <> '7001' then raise exception 'FAIL[T6]: R1 debía seguir con el 7001 (tiene %)', a; end if;
  raise notice 'T6 ok: el partido del acta 7001 no se pisa';
end $$;

-- ══════════ T7 · la jornada y el lado cuentan, con su ancla ══════════
do $$
declare r text; a text;
begin
  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8051', 5, null, null,
         null, 'Rival Dos', '9001', 'Infantil A', null, null, 'pendiente');
  if r is distinct from 'creado' then raise exception 'FAIL[T7]: otra jornada debía crear (devolvió %)', r; end if;

  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8052', 2, null, null,
         '9001', 'Infantil A', null, 'Rival Dos', null, null, 'pendiente');
  if r is distinct from 'creado' then raise exception 'FAIL[T7]: local y visitante cambiados debía crear (devolvió %)', r; end if;

  select acta_code into a from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000003';
  if a <> 'PROVISIONAL-J2-1' then raise exception 'FAIL[T7]: P3 no debía cambiar todavía (acta %)', a; end if;

  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8003', 2, '2026-10-24', null,
         null, 'Rival Dos', '9001', 'Infantil A', 0, 3, 'jugado');
  if r is distinct from 'por_jornada' then raise exception 'FAIL[T7]: el ancla, P3 tal cual, debía emparejar (devolvió %)', r; end if;
  select acta_code into a from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000003';
  if a <> '8003' then raise exception 'FAIL[T7]: P3 debía llevar el 8003 (tiene %)', a; end if;
  raise notice 'T7 ok: J5 y lados cambiados crean; P3 tal cual empareja';
end $$;

-- ══════════ T8 · dentro del grupo ══════════
do $$
declare r text; a text;
begin
  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8008', 1, '2026-10-17', null,
         null, 'Mismo Local', null, 'Mismo Visitante', 0, 0, 'jugado');
  if r is distinct from 'creado' then raise exception 'FAIL[T8]: el provisional de G2 no es de G (devolvió %)', r; end if;
  select acta_code into a from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000007';
  if a <> 'PROVISIONAL-J1-1' then raise exception 'FAIL[T8]: Q1 (G2) no debía cambiar (acta %)', a; end if;

  r := public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '9999', 7, null, null,
         null, 'Nuevo L', null, 'Nuevo V', null, null, 'pendiente');
  if r is distinct from 'creado' then raise exception 'FAIL[T8]: el acta 9999 de G2 no es de G (devolvió %)', r; end if;
  select home_team_name into a from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000009';
  if a <> 'Otro L' then raise exception 'FAIL[T8]: Q2 (G2) no debía cambiar (local %)', a; end if;
  raise notice 'T8 ok: ni un provisional ni un acta de otro grupo se tocan';
end $$;

-- ══════════ T9 · dos provisionales emparejan: lanza y no toca nada ══════════
do $$
declare n int; antes int;
begin
  select count(*) into antes from public.ffcv_group_matches where group_id = 'c0e76000-0000-4000-8000-000000000001';
  begin
    perform public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8004', 4, '2026-11-07', null,
              null, 'Doble L', null, 'Doble V', 1, 1, 'jugado');
    raise exception 'FAIL[T9]: con dos provisionales emparejados debía lanzar';
  exception when sqlstate '21000' then null;
  end;
  select count(*) into n from public.ffcv_group_matches
   where id in ('c0e77000-0000-4000-8000-000000000005', 'c0e77000-0000-4000-8000-000000000006')
     and acta_code like 'PROVISIONAL-J4-%';
  if n <> 2 then raise exception 'FAIL[T9]: D1 y D2 debían seguir provisionales (%)', n; end if;
  select count(*) into n from public.ffcv_group_matches where group_id = 'c0e76000-0000-4000-8000-000000000001';
  if n <> antes then raise exception 'FAIL[T9]: G no debía crecer (% → %)', antes, n; end if;
  raise notice 'T9 ok: 21000 y D1/D2 intactos';
end $$;

-- ══════════ T10 · el director de A lee G pero no guarda ══════════
set local "request.jwt.claims" = '{"sub":"c0e70000-0000-4000-8000-000000000002","role":"authenticated"}';

do $$
declare n int;
begin
  select count(*) into n from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000008';
  if n <> 1 then
    raise exception 'FAIL[T10]: el director debía LEER P5 (filas=%); sin eso el 42501 no mide nada', n;
  end if;
  begin
    perform public.ffcv_guardar_partido('c0e76000-0000-4000-8000-000000000001', '8010', 6, '2026-11-21', null,
              null, 'Solo L', null, 'Solo V', 9, 9, 'jugado');
    raise exception 'FAIL[T10]: el director no debía poder guardar';
  exception when insufficient_privilege then null;
  end;
  raise notice 'T10 ok: 42501 para el director';
end $$;

reset role;

do $$
declare m public.ffcv_group_matches;
begin
  select * into m from public.ffcv_group_matches where id = 'c0e77000-0000-4000-8000-000000000008';
  if m.acta_code <> 'PROVISIONAL-J6-1' or m.home_goals <> 1 then
    raise exception 'FAIL[T10]: P5 debía seguir provisional y 1-0 (%)', row_to_json(m);
  end if;
  raise notice 'T10 ok: P5 sigue provisional y 1-0';
end $$;

rollback;
