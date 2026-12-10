-- Informes — slug `informes` reservado (mig 20261133000000).
--
-- INVARIANTE: ningún club puede crearse con el slug `informes`, que ahora es una ruta de
-- la web (`/{idioma}/informes`). Un slug normal pasa.
--
-- Casos:
--   I1. crear club con slug 'informes' → FALLA (slug_reserved).
--   I2. is_reserved_slug('informes') → true; la lista anterior sigue; un slug real, no.
--   I3. crear club con slug normal 'informes-cf' → PASA (solo se reserva la palabra exacta).
\ir helpers/auth_users.sql

begin;

select pg_temp.new_test_user('f14a0004-0000-4000-8000-000000000001', 'informes-super@test.local', '{"full_name":"Informes Super"}'::jsonb);
insert into public.platform_admins (profile_id) values ('f14a0004-0000-4000-8000-000000000001');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"f14a0004-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
declare
  v_club_id uuid;
begin
  -- Premisa: el caller es superadmin; si no, I1 fallaría con 'forbidden' y pasaría por
  -- la razón equivocada.
  if not public.is_superadmin() then
    raise exception 'FAIL [premisa]: el caller no es superadmin';
  end if;

  begin
    perform public.platform_create_club('Club Informes', 'informes', 'es');
    raise exception 'FAIL [I1]: crear club con slug "informes" debería fallar';
  exception
    when others then
      if sqlerrm <> 'slug_reserved' then
        raise exception 'FAIL [I1]: esperaba slug_reserved, obtuve "%"', sqlerrm;
      end if;
  end;

  if not public.is_reserved_slug('informes') then
    raise exception 'FAIL [I2]: "informes" debería estar reservado';
  end if;
  if not (public.is_reserved_slug('calendario') and public.is_reserved_slug('demo')) then
    raise exception 'FAIL [I2]: se ha perdido la lista anterior';
  end if;
  if public.is_reserved_slug('udfonteta') then
    raise exception 'FAIL [I2]: un slug de club real ha quedado reservado';
  end if;

  v_club_id := public.platform_create_club('Informes CF', 'informes-cf', 'es');
  if v_club_id is null then
    raise exception 'FAIL [I3]: un slug normal debería crear el club';
  end if;
end;
$$;

rollback;

\echo '✅ Informes: slug informes reservado.'
