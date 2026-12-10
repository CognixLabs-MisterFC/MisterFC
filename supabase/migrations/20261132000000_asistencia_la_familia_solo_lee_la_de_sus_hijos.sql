-- ─────────────────────────────────────────────────────────────────────────────
-- La familia solo lee la asistencia de SUS hijos (decisión de Jose, 10-12-2026:
-- «Que una familia pueda leer códigos de salud y notas de otros menores hay que
-- taparlo ya.»).
--
-- Antes: `training_attendance_select_member` (20260601000000) pedía solo ser miembro
-- del club. Lo único que recortaba era la RLS de `events`, que a una cuenta de
-- jugador/familia le deja ver los entrenos de su equipo. Resultado (medido en local
-- el 10-12-2026): una familia leía el código (lesionado, enfermo…) y las notas de
-- todos los compañeros de equipo de su hijo.
--
-- Ahora:
--   · rol de club distinto de 'jugador' (admin_club, director, coordinador,
--     entrenadores; el superadmin entra como admin_club) → IGUAL que antes.
--   · rol 'jugador' (la cuenta del jugador o de su familia) → solo las filas de los
--     jugadores vinculados a su cuenta (`user_is_account_of_player`).
--   · sin membresía activa en el club → nada, igual que antes.
--
-- La condición de club y la RLS de `events` (la subconsulta la sigue pasando) se
-- mantienen; solo se añade el recorte por jugador. Mismo nombre de política.
-- Escritura (insert/update/delete) intacta.
-- ─────────────────────────────────────────────────────────────────────────────

drop policy if exists training_attendance_select_member on public.training_attendance;

create policy training_attendance_select_member on public.training_attendance
  for select to authenticated
  using (
    exists (
      select 1 from public.events e
       where e.id = training_attendance.event_id
         and public.user_role_in_club(e.club_id) is not null
         and (
           public.user_role_in_club(e.club_id) <> 'jugador'
           or public.user_is_account_of_player(training_attendance.player_id)
         )
    )
  );

comment on policy training_attendance_select_member on public.training_attendance is
  'Staff del club (cualquier rol salvo jugador): toda la asistencia de los entrenos '
  'que ve. Cuenta de jugador/familia: solo la de los jugadores vinculados a su cuenta '
  '(decisión de Jose, 10-12-2026: no leer códigos de salud ni notas de otros menores).';
