-- Competición: la jornada de una sanción.
-- Verifica la migración 20261139000000_competicion_sanciones_jornada.sql.
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise 'FAIL[...]'; el actor se
-- cambia con `request.jwt.claims`; lo que NO debía cambiar lo lee `postgres`.
--
-- Casos:
--   T1. CONTROL POSITIVO: el actor es superadmin y el grupo G existe.
--   T2. `ffcv_sustituir_sanciones` guarda la jornada que trae la fila (3) y deja NULL en la
--       que no la trae; las dos entran.
--   T3. Jornada 0 → 23514, y las sanciones de T2 siguen enteras (la llamada no borró nada).
--   T4. La reescritura no cambió quién la llama: `authenticated` sigue con EXECUTE, `anon`
--       no; y sigue siendo SECURITY INVOKER.
\ir helpers/auth_users.sql

begin;

select pg_temp.new_test_user('c0e80000-0000-4000-8000-000000000001', 'sj-super@test.local', '{"full_name":"Super"}'::jsonb);
insert into public.platform_admins (profile_id) values ('c0e80000-0000-4000-8000-000000000001');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c0e80000-0000-4000-8000-000000000001","role":"authenticated"}';

-- ══════════ T1 · CONTROL POSITIVO ══════════
do $$
declare n int;
begin
  if public.is_superadmin() is not true then
    raise exception 'FAIL[T1]: el actor no es superadmin; el resto no mide nada';
  end if;
  insert into public.ffcv_groups (id, season_code, competition_code, group_code)
  values ('c0e86000-0000-4000-8000-000000000001', '22', '100', '300');
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL[T1]: el grupo debía entrar (filas=%)', n; end if;
  raise notice 'T1 ok: superadmin y grupo G';
end $$;

-- ══════════ T2 · con jornada y sin ella ══════════
do $$
declare n int; r3 int; rnull int;
begin
  select public.ffcv_sustituir_sanciones('c0e86000-0000-4000-8000-000000000001', '9001', '[
    {"person_kind":"jugador","person_name":"Con Jornada","sanctioned_on":"2026-10-20","matches_banned":1,"round":3},
    {"person_kind":"delegado","person_name":"Sin Jornada"}
  ]'::jsonb) into n;
  if n <> 2 then raise exception 'FAIL[T2]: debían entrar 2 sanciones (devolvió %)', n; end if;

  select round into r3 from public.ffcv_group_sanctions where person_name = 'Con Jornada';
  if r3 is distinct from 3 then raise exception 'FAIL[T2]: «Con Jornada» debía guardar la 3 (tiene %)', r3; end if;
  select count(*) into rnull from public.ffcv_group_sanctions where person_name = 'Sin Jornada' and round is null;
  if rnull <> 1 then raise exception 'FAIL[T2]: «Sin Jornada» debía quedar con round NULL'; end if;
  raise notice 'T2 ok: la jornada se guarda si viene y queda NULL si no';
end $$;

-- ══════════ T3 · jornada 0 ══════════
do $$
begin
  begin
    perform public.ffcv_sustituir_sanciones('c0e86000-0000-4000-8000-000000000001', '9001',
      '[{"person_kind":"jugador","person_name":"Jornada Cero","round":0}]'::jsonb);
    raise exception 'FAIL[T3]: la jornada 0 debía rechazarse';
  exception when check_violation then null;
  end;
  raise notice 'T3 ok: jornada 0 → 23514';
end $$;

reset role;

do $$
declare n int;
begin
  select count(*) into n from public.ffcv_group_sanctions
   where group_id = 'c0e86000-0000-4000-8000-000000000001'
     and person_name in ('Con Jornada', 'Sin Jornada');
  if n <> 2 then raise exception 'FAIL[T3]: las 2 sanciones de T2 debían seguir (hay %)', n; end if;
  raise notice 'T3 ok: lo que había sigue entero';
end $$;

-- ══════════ T4 · la reescritura no cambió los permisos ══════════
do $$
declare f regprocedure := 'public.ffcv_sustituir_sanciones(uuid,text,jsonb)'::regprocedure;
begin
  if not has_function_privilege('authenticated', f, 'EXECUTE') then
    raise exception 'FAIL[T4]: authenticated perdió el EXECUTE';
  end if;
  if has_function_privilege('anon', f, 'EXECUTE') then
    raise exception 'FAIL[T4]: anon no debía tener EXECUTE';
  end if;
  if (select prosecdef from pg_proc where oid = f) then
    raise exception 'FAIL[T4]: debía seguir siendo SECURITY INVOKER';
  end if;
  raise notice 'T4 ok: EXECUTE para authenticated, no para anon, y SECURITY INVOKER';
end $$;

rollback;
