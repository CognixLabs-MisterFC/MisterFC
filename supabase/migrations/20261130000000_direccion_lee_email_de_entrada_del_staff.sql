-- La dirección del club ve el EMAIL DE ENTRADA de su cuerpo técnico.
--
-- ── POR QUÉ HACE FALTA UNA FUNCIÓN ─────────────────────────────────────────
--
-- En Cuerpo técnico no se veía el email de los entrenadores. El correo con el que
-- una persona entra en la app vive solo en `auth.users.email`, que ningún cliente
-- de la app puede leer (`public.profiles` no tiene columna de correo; ver
-- 20261086000000_club_member_by_email.sql). Lo único que la pantalla tenía era
-- `memberships.contact_email`, un contacto que el club teclea a mano y que en
-- producción estaba vacío en todas las fichas de staff (medido el 10-12-2026).
--
-- Decisión de Jose, 10-12-2026: «La (a): el email de entrada, con la función
-- nueva que solo se lo da a la dirección de ese club. Y que se vea en el listado
-- de Cuerpo técnico, no solo en la ficha.»
--
-- ── QUÉ DEVUELVE ───────────────────────────────────────────────────────────
--
-- Una fila por MIEMBRO VIVO DEL CUERPO TÉCNICO de ese club (`left_at is null`,
-- rol distinto de 'jugador'): su membership y su correo de entrada. Es el mismo
-- conjunto que lista la pantalla de Cuerpo técnico. NUNCA devuelve correos de
-- familias (rol 'jugador'), de miembros que ya se fueron ni de otros clubes.
--
-- `contact_email` sigue siendo otra cosa y no se toca.
--
-- ── QUIÉN PUEDE PREGUNTAR ──────────────────────────────────────────────────
--
-- Solo la DIRECCIÓN DE ESE CLUB: admin_club y director (`user_role_in_club`, que
-- además trata al superadmin de plataforma como admin_club, como en el resto de la
-- casa). Coordinador, entrenadores, familias o alguien de otro club → 'forbidden'.
-- Se lanza en vez de devolver cero filas para que un «no puedes» no se lea en
-- pantalla como «no tiene email».
--
-- Sin tabla nueva, sin policy nueva.

create or replace function public.club_staff_login_emails(p_club_id uuid)
returns table (
  membership_id uuid,
  email text
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if coalesce(public.user_role_in_club(p_club_id), '') not in ('admin_club', 'director') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  return query
  select m.id, u.email::text
    from public.memberships m
    join auth.users u on u.id = m.profile_id
   where m.club_id = p_club_id
     and m.left_at is null
     and m.role <> 'jugador'
     and u.deleted_at is null;
end;
$function$;

comment on function public.club_staff_login_emails(uuid) is
  'Email de entrada (auth.users) del cuerpo técnico vivo de un club. Solo admin_club/director de ESE club (superadmin vía user_role_in_club); el resto, forbidden. Nunca familias, bajas ni otros clubes. Decisión de Jose 10-12-2026.';

revoke all on function public.club_staff_login_emails(uuid) from public;
revoke all on function public.club_staff_login_emails(uuid) from anon;
grant execute on function public.club_staff_login_emails(uuid) to authenticated;
grant execute on function public.club_staff_login_emails(uuid) to service_role;
