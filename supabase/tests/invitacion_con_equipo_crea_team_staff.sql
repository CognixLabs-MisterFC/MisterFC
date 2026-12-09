-- 09-12-2026 · Aceptar una invitación de club CON EQUIPO deja al invitado EN ESE EQUIPO.
--
-- EL FALLO. El director invitó a un entrenador a UDFonteta eligiendo el Infantil B;
-- al aceptar, el entrenador entró en el club pero NO en el equipo. La invitación tenía
-- `team_id` y `team_staff_role` NULL, y `accept_pending_invitations` solo inserta en
-- `team_staff` con LOS DOS. Desde #643 (19-09) nada escribía `team_staff_role`: ahora
-- lo escribe `performStaffInvite` (core, `teamStaffRoleForInvite`) a partir del rol.
--
-- Este fichero acepta DE VERDAD las tres filas que core escribe hoy al invitar con
-- equipo —los tres pares (role, team_staff_role) de `teamStaffRoleForInvite`, que son
-- los que admite la CHECK `invitations_team_staff_role_consistency`— y comprueba que
-- cada una deja su fila de cuerpo técnico. Si alguien cambia los pares en core sin
-- cambiarlos aquí, el test unitario `staff-invite.test.ts` los nombra igual.
--
-- Convención del repo: BEGIN/ROLLBACK; asserts con DO + raise exception 'FAIL[...]';
-- auth.uid() con `set local "request.jwt.claims"`.
--
--   T0. La aceptación viva exige los dos campos (si cambiara, este test mide otra cosa).
--   T1. role=entrenador_principal + equipo → team_staff ACTIVO como entrenador_principal.
--   T2. role=entrenador_ayudante  + equipo → team_staff ACTIVO como entrenador_ayudante.
--   T3. role=coordinador          + equipo → team_staff ACTIVO como coordinador.
--   T4. Cada uno queda en SU equipo y solo en él (ni se cruzan ni se duplican).
\ir helpers/auth_users.sql

begin;

-- ── T0 ───────────────────────────────────────────────────────────────────────────────
do $$
begin
  if (select prosrc from pg_proc
       where oid = 'public.accept_pending_invitations'::regproc)
     not like '%v_inv.team_id is not null and v_inv.team_staff_role is not null%'
  then
    raise exception 'FAIL[T0]: accept_pending_invitations ya no condiciona team_staff a team_id + team_staff_role; revisar qué mide este test';
  end if;
end $$;

-- ── Usuarios: los tres invitados ─────────────────────────────────────────────────────
select pg_temp.new_test_user('e9aa0000-0000-4000-8000-000000000001', 'ice-principal@test.local',   '{"full_name":"Principal"}'::jsonb);
select pg_temp.new_test_user('e9aa0000-0000-4000-8000-000000000002', 'ice-ayudante@test.local',    '{"full_name":"Ayudante"}'::jsonb);
select pg_temp.new_test_user('e9aa0000-0000-4000-8000-000000000003', 'ice-coordinador@test.local', '{"full_name":"Coordinador"}'::jsonb);

-- ── Club, temporada activa (la exige la aceptación), categoría y tres equipos ───────
insert into public.clubs (id, name, slug) values
  ('e9000000-0000-4000-8000-0000000000c1', 'Club ICE', 'club-ice');
insert into public.seasons (club_id, label, status) values
  ('e9000000-0000-4000-8000-0000000000c1', '2025-26', 'active');
insert into public.categories (id, club_id, name) values
  ('e9000000-0000-4000-8000-000000000ca1', 'e9000000-0000-4000-8000-0000000000c1', 'Cat ICE');
insert into public.teams (id, category_id, name, format, color, season) values
  ('e9000000-0000-4000-8000-000000000701', 'e9000000-0000-4000-8000-000000000ca1', 'Infantil B', 'F7', '#10B981', '2025-26'),
  ('e9000000-0000-4000-8000-000000000702', 'e9000000-0000-4000-8000-000000000ca1', 'Alevín A',   'F7', '#10B981', '2025-26'),
  ('e9000000-0000-4000-8000-000000000703', 'e9000000-0000-4000-8000-000000000ca1', 'Cadete A',   'F7', '#10B981', '2025-26');

-- ── Las invitaciones, tal como las escribe core al invitar con equipo ────────────────
insert into public.invitations (id, email, club_id, role, team_id, team_staff_role, token, expires_at) values
  ('e9cc0000-0000-4000-8000-000000000001', 'ice-principal@test.local',   'e9000000-0000-4000-8000-0000000000c1',
   'entrenador_principal', 'e9000000-0000-4000-8000-000000000701', 'entrenador_principal',
   'e9cc0000-0000-4000-8000-0000000000a1', now() + interval '7 days'),
  ('e9cc0000-0000-4000-8000-000000000002', 'ice-ayudante@test.local',    'e9000000-0000-4000-8000-0000000000c1',
   'entrenador_ayudante',  'e9000000-0000-4000-8000-000000000702', 'entrenador_ayudante',
   'e9cc0000-0000-4000-8000-0000000000a2', now() + interval '7 days'),
  ('e9cc0000-0000-4000-8000-000000000003', 'ice-coordinador@test.local', 'e9000000-0000-4000-8000-0000000000c1',
   'coordinador',          'e9000000-0000-4000-8000-000000000703', 'coordinador',
   'e9cc0000-0000-4000-8000-0000000000a3', now() + interval '7 days');

-- ── Ancla positiva: antes de aceptar, NINGUNO está en ningún equipo ─────────────────
do $$ begin
  if exists (select 1 from public.team_staff ts join public.memberships m on m.id = ts.membership_id
              where m.profile_id::text like 'e9aa0000-%') then
    raise exception 'FAIL[premisa]: hay team_staff de los invitados antes de aceptar';
  end if;
end $$;

-- ── Cada uno acepta SU invitación ────────────────────────────────────────────────────
set local "request.jwt.claims" = '{"sub":"e9aa0000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.accept_pending_invitations('e9cc0000-0000-4000-8000-0000000000a1', true, true);
set local "request.jwt.claims" = '{"sub":"e9aa0000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.accept_pending_invitations('e9cc0000-0000-4000-8000-0000000000a2', true, true);
set local "request.jwt.claims" = '{"sub":"e9aa0000-0000-4000-8000-000000000003","role":"authenticated"}';
select public.accept_pending_invitations('e9cc0000-0000-4000-8000-0000000000a3', true, true);

-- ── T1..T3: cada uno, en su equipo, con su función, activo ──────────────────────────
do $$
declare
  c record;
begin
  for c in
    select * from (values
      ('T1', 'e9aa0000-0000-4000-8000-000000000001'::uuid, 'e9000000-0000-4000-8000-000000000701'::uuid, 'entrenador_principal'),
      ('T2', 'e9aa0000-0000-4000-8000-000000000002'::uuid, 'e9000000-0000-4000-8000-000000000702'::uuid, 'entrenador_ayudante'),
      ('T3', 'e9aa0000-0000-4000-8000-000000000003'::uuid, 'e9000000-0000-4000-8000-000000000703'::uuid, 'coordinador')
    ) as v(caso, perfil, equipo, funcion)
  loop
    -- Primero que la aceptación CORRIÓ: sin membresía, un «no hay team_staff» no
    -- diría nada del equipo.
    if not exists (select 1 from public.memberships
                    where profile_id = c.perfil and club_id = 'e9000000-0000-4000-8000-0000000000c1'
                      and left_at is null) then
      raise exception 'FAIL[%]: la aceptación no creó la membresía (no corrió)', c.caso;
    end if;
    if not exists (select 1 from public.team_staff ts join public.memberships m on m.id = ts.membership_id
                    where m.profile_id = c.perfil and ts.team_id = c.equipo
                      and ts.staff_role = c.funcion and ts.left_at is null) then
      raise exception 'FAIL[%]: aceptó una invitación con equipo y NO quedó en el equipo como %', c.caso, c.funcion;
    end if;
  end loop;
end $$;

-- ── T4: una fila por invitado, ni cruces ni duplicados ──────────────────────────────
do $$
declare v_n int;
begin
  select count(*) into v_n from public.team_staff ts join public.memberships m on m.id = ts.membership_id
   where m.profile_id::text like 'e9aa0000-%';
  if v_n <> 3 then
    raise exception 'FAIL[T4]: % filas de team_staff para los 3 invitados, esperaba 3', v_n;
  end if;
end $$;

rollback;
