-- La fuente de la FFCV de cada club y el registro de cada descarga.
-- Verifica la migración 20261135000000_ffcv_fuente_del_club_y_registro.sql.
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise 'FAIL[...]'; el actor se
-- cambia con `request.jwt.claims` y las aserciones de AUSENCIA las lee `postgres`, que ve
-- todas las filas (un «0» leído con el rol que no ve la fila no afirmaría nada).
--
-- Casos:
--   T1. CONTROL POSITIVO: el superadmin elige la web del club con su origen https → 1 fila.
--       Sin él, los rechazos de T4–T6 podrían ser un grant roto y no la regla.
--   T2. El DIRECTOR del mismo club no la ve (0 filas) aunque exista. La ausencia se
--       afirma también desde postgres: la fila SÍ está.
--   T3. El director no puede elegir fuente: INSERT → 42501 (RLS), en un club SIN fila,
--       para que el rechazo no pueda venir de la clave primaria.
--   T4. `web_club` sin URL → 23514. Una fuente que no puede leer nada.
--   T5. La URL con ruta o en http:// → 23514. El lector le pone /partidos detrás.
--   T6. Una fuente que no existe → 23514.
--   T7. El superadmin CAMBIA de fuente a la API (el «ajuste») → 1 fila, sin URL.
--   T8. Registro: el superadmin abre una descarga `running` y la cierra en `ok` con su
--       hora de fin y recuentos → 1 fila en cada paso.
--   T9. `running` con hora de fin, y `ok` sin ella → 23514 los dos.
--   T10. Sección que no es de las seis → 23514; recuento negativo → 23514.
--   T11. El director no ve el registro (0 filas) y no puede escribir en él (42501).
--   T12. `anon` no tiene ningún privilegio sobre las dos tablas.
\ir helpers/auth_users.sql

begin;

select pg_temp.new_test_user('f5c00000-0000-4000-8000-000000000001', 'ffcvsrc-super@test.local',    '{"full_name":"Super"}'::jsonb);
select pg_temp.new_test_user('f5c00000-0000-4000-8000-000000000002', 'ffcvsrc-director@test.local', '{"full_name":"Director"}'::jsonb);

insert into public.clubs (id, name, slug) values
  ('f5c10000-0000-4000-8000-0000000000c1', 'Club FFCVSRC', 'club-ffcvsrc'),
  -- C2 no tiene fuente: T3 intenta crearle una. En C1 ya hay fila (T1) y el INSERT del
  -- director chocaría con la clave primaria aunque la RLS le dejara (medido con mutación).
  ('f5c10000-0000-4000-8000-0000000000c2', 'Club FFCVSRC 2', 'club-ffcvsrc-2');

insert into public.memberships (id, profile_id, club_id, role) values
  ('f5c20000-0000-4000-8000-000000000002', 'f5c00000-0000-4000-8000-000000000002',
   'f5c10000-0000-4000-8000-0000000000c1', 'director'),
  ('f5c20000-0000-4000-8000-000000000003', 'f5c00000-0000-4000-8000-000000000002',
   'f5c10000-0000-4000-8000-0000000000c2', 'director');

insert into public.platform_admins (profile_id) values ('f5c00000-0000-4000-8000-000000000001');

-- ══════════ T1 · CONTROL POSITIVO: el superadmin elige la web del club ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"f5c00000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
declare n int; v_super boolean;
begin
  select public.is_superadmin() into v_super;
  if v_super is not true then
    raise exception 'FAIL[T1]: el actor no es superadmin; el resto del caso no mide nada';
  end if;
  insert into public.ffcv_club_sources (club_id, source, web_base_url, updated_by)
  values ('f5c10000-0000-4000-8000-0000000000c1', 'web_club', 'https://club.test',
          'f5c00000-0000-4000-8000-000000000001');
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FAIL[T1]: el superadmin debía poder elegir fuente (filas=%)', n;
  end if;
  select count(*) into n from public.ffcv_club_sources where club_id = 'f5c10000-0000-4000-8000-0000000000c1';
  if n <> 1 then
    raise exception 'FAIL[T1]: el superadmin debía leer la fuente que acaba de elegir (filas=%)', n;
  end if;
  raise notice 'T1 ok: el superadmin elige web_club con su origen (1 fila)';
end $$;

-- ══════════ T2 · el director no la ve ══════════
set local "request.jwt.claims" = '{"sub":"f5c00000-0000-4000-8000-000000000002","role":"authenticated"}';

do $$
declare n int;
begin
  select count(*) into n from public.ffcv_club_sources;
  if n <> 0 then
    raise exception 'FAIL[T2]: el director no debía ver la fuente de la FFCV (filas=%)', n;
  end if;
  raise notice 'T2 ok: el director lee 0 filas';
end $$;

reset role;
do $$
declare n int;
begin
  select count(*) into n from public.ffcv_club_sources where club_id = 'f5c10000-0000-4000-8000-0000000000c1';
  if n <> 1 then
    raise exception 'FAIL[T2]: la fila tenía que existir para que el 0 del director signifique algo (filas=%)', n;
  end if;
  raise notice 'T2 ok: y la fila existe (1)';
end $$;

-- ══════════ T3 · el director no puede elegir fuente ══════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"f5c00000-0000-4000-8000-000000000002","role":"authenticated"}';

do $$
begin
  begin
    insert into public.ffcv_club_sources (club_id, source)
    values ('f5c10000-0000-4000-8000-0000000000c2', 'api_ffcv');
    raise exception 'FAIL[T3]: el director ha podido elegir la fuente de la FFCV';
  exception when insufficient_privilege then
    raise notice 'T3 ok: el director no elige fuente (42501)';
  end;
end $$;

-- ══════════ T4–T6 · los CHECK, con el superadmin (el que SÍ puede escribir) ══════════
set local "request.jwt.claims" = '{"sub":"f5c00000-0000-4000-8000-000000000001","role":"authenticated"}';

do $$
begin
  begin
    update public.ffcv_club_sources set web_base_url = null
     where club_id = 'f5c10000-0000-4000-8000-0000000000c1';
    raise exception 'FAIL[T4]: web_club sin URL ha entrado';
  exception when check_violation then
    raise notice 'T4 ok: web_club sin URL rechazada (23514)';
  end;

  begin
    update public.ffcv_club_sources set web_base_url = 'https://club.test/partidos'
     where club_id = 'f5c10000-0000-4000-8000-0000000000c1';
    raise exception 'FAIL[T5]: una URL con ruta ha entrado';
  exception when check_violation then
    raise notice 'T5 ok: URL con ruta rechazada (23514)';
  end;

  begin
    update public.ffcv_club_sources set web_base_url = 'http://club.test'
     where club_id = 'f5c10000-0000-4000-8000-0000000000c1';
    raise exception 'FAIL[T5]: una URL http:// ha entrado';
  exception when check_violation then
    raise notice 'T5 ok: URL http rechazada (23514)';
  end;

  begin
    update public.ffcv_club_sources set source = 'otra'
     where club_id = 'f5c10000-0000-4000-8000-0000000000c1';
    raise exception 'FAIL[T6]: una fuente inventada ha entrado';
  exception when check_violation then
    raise notice 'T6 ok: fuente inventada rechazada (23514)';
  end;
end $$;

-- ══════════ T7 · el ajuste: cambiar a la API ══════════
do $$
declare n int;
begin
  update public.ffcv_club_sources set source = 'api_ffcv', web_base_url = null, updated_at = now()
   where club_id = 'f5c10000-0000-4000-8000-0000000000c1';
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FAIL[T7]: el superadmin debía poder cambiar a la API (filas=%)', n;
  end if;
  raise notice 'T7 ok: cambio de fuente a api_ffcv (1 fila)';
end $$;

-- ══════════ T8 · el registro: abrir y cerrar una descarga ══════════
do $$
declare n int;
begin
  insert into public.ffcv_sync_runs (id, club_id, section, source, scope, triggered_by)
  values ('f5c30000-0000-4000-8000-000000000001', 'f5c10000-0000-4000-8000-0000000000c1',
          'partidos', 'web_club', 'temporada', 'f5c00000-0000-4000-8000-000000000001');
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FAIL[T8]: el superadmin debía poder abrir una descarga (filas=%)', n;
  end if;

  update public.ffcv_sync_runs
     set status = 'ok', finished_at = now(), teams_ok = 15, teams_failed = 0,
         read_count = 319, created = 0, updated = 2, unchanged = 317, omitted = 0
   where id = 'f5c30000-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'FAIL[T8]: el superadmin debía poder cerrar la descarga (filas=%)', n;
  end if;
  raise notice 'T8 ok: descarga abierta en running y cerrada en ok';
end $$;

-- ══════════ T9 · en curso ⇔ sin hora de fin ══════════
do $$
begin
  begin
    insert into public.ffcv_sync_runs (club_id, section, source, scope, status, finished_at)
    values ('f5c10000-0000-4000-8000-0000000000c1', 'partidos', 'web_club', 'temporada', 'running', now());
    raise exception 'FAIL[T9]: una descarga en curso con hora de fin ha entrado';
  exception when check_violation then
    raise notice 'T9 ok: running con fin rechazada (23514)';
  end;

  begin
    insert into public.ffcv_sync_runs (club_id, section, source, scope, status)
    values ('f5c10000-0000-4000-8000-0000000000c1', 'partidos', 'web_club', 'temporada', 'ok');
    raise exception 'FAIL[T9]: una descarga terminada sin hora de fin ha entrado';
  exception when check_violation then
    raise notice 'T9 ok: ok sin fin rechazada (23514)';
  end;
end $$;

-- ══════════ T10 · sección y recuentos ══════════
do $$
begin
  begin
    insert into public.ffcv_sync_runs (club_id, section, source, scope)
    values ('f5c10000-0000-4000-8000-0000000000c1', 'goleadores', 'web_club', 'temporada');
    raise exception 'FAIL[T10]: una sección que no es de las seis ha entrado';
  exception when check_violation then
    raise notice 'T10 ok: sección inventada rechazada (23514)';
  end;

  begin
    insert into public.ffcv_sync_runs (club_id, section, source, scope, created)
    values ('f5c10000-0000-4000-8000-0000000000c1', 'partidos', 'web_club', 'temporada', -1);
    raise exception 'FAIL[T10]: un recuento negativo ha entrado';
  exception when check_violation then
    raise notice 'T10 ok: recuento negativo rechazado (23514)';
  end;
end $$;

-- ══════════ T11 · el director y el registro ══════════
set local "request.jwt.claims" = '{"sub":"f5c00000-0000-4000-8000-000000000002","role":"authenticated"}';

do $$
declare n int;
begin
  select count(*) into n from public.ffcv_sync_runs;
  if n <> 0 then
    raise exception 'FAIL[T11]: el director no debía ver el registro (filas=%)', n;
  end if;

  update public.ffcv_sync_runs set error = 'tocado'
   where id = 'f5c30000-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'FAIL[T11]: el director ha cambiado una descarga (filas=%)', n;
  end if;

  begin
    insert into public.ffcv_sync_runs (club_id, section, source, scope)
    values ('f5c10000-0000-4000-8000-0000000000c1', 'partidos', 'web_club', 'temporada');
    raise exception 'FAIL[T11]: el director ha abierto una descarga';
  exception when insufficient_privilege then
    raise notice 'T11 ok: el director no ve, no cambia y no abre descargas';
  end;
end $$;

reset role;
do $$
declare n int;
begin
  select count(*) into n from public.ffcv_sync_runs
   where id = 'f5c30000-0000-4000-8000-000000000001' and error is null and status = 'ok';
  if n <> 1 then
    raise exception 'FAIL[T11]: la descarga tenía que seguir intacta y visible para postgres (filas=%)', n;
  end if;
  raise notice 'T11 ok: la descarga sigue intacta (1)';
end $$;

-- ══════════ T12 · anon, nada ══════════
do $$
begin
  if has_table_privilege('anon', 'public.ffcv_club_sources', 'SELECT')
     or has_table_privilege('anon', 'public.ffcv_club_sources', 'INSERT')
     or has_table_privilege('anon', 'public.ffcv_sync_runs', 'SELECT')
     or has_table_privilege('anon', 'public.ffcv_sync_runs', 'INSERT') then
    raise exception 'FAIL[T12]: anon conserva privilegios sobre las tablas de la FFCV';
  end if;
  if not has_table_privilege('authenticated', 'public.ffcv_sync_runs', 'SELECT') then
    raise exception 'FAIL[T12]: authenticated debía conservar el grant (la puerta es la RLS)';
  end if;
  raise notice 'T12 ok: anon sin privilegios; authenticated con grant y RLS';
end $$;

rollback;
