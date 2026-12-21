-- Competición — el aviso de sanción nueva llega TAMBIÉN al COORDINADOR del equipo
-- (decisión de Jose, 21-12-2026: «Son los cinco puestos, no cuatro»).
--
-- 20261141 avisaba a los cuatro puestos de `team_staff` (entrenador principal, ayudante,
-- preparador físico y delegado). `team_staff.staff_role` tiene un quinto, `coordinador`
-- (desde 20261008), y los coordinadores de un club están en todos sus equipos: tienen
-- que enterarse de las sanciones. Lo único que cambia es la lista de puestos; el resto
-- de `ffcv_avisar_sanciones_nuevas` es el cuerpo de 20261141 tal cual.
--
-- CREATE OR REPLACE conserva los permisos (solo `authenticated`, y dentro solo el
-- superadmin pasa). 20261141 no se toca: ya está aplicada.

-- La función que se reescribe tiene que ser la de 20261141 (md5 leído de producción):
-- si alguien la cambió entre medias, esta migración no la pisa.
do $$
declare v text;
begin
  select md5(prosrc) into v from pg_proc
   where oid = 'public.ffcv_avisar_sanciones_nuevas(uuid,text,jsonb)'::regprocedure;
  if v is distinct from '06dfa23ceafc1ac195968d03dc31b8a5' then
    raise exception 'ffcv_avisar_sanciones_nuevas no es la que se leyó (md5 %): no se reescribe', v;
  end if;
end $$;

create or replace function public.ffcv_avisar_sanciones_nuevas(
  p_group_id  uuid,
  p_team_code text,
  p_previas   jsonb
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_primera boolean;
  n         integer;
begin
  if not public.is_superadmin() then
    raise exception 'solo superadmin' using errcode = '42501';
  end if;

  insert into public.ffcv_group_sanction_loads (group_id, team_code)
  values (p_group_id, p_team_code)
  on conflict do nothing;
  get diagnostics n = row_count;
  v_primera := n = 1;

  with previas as (
    select x.person_kind, x.person_name, x.sanctioned_on, x.round
    from jsonb_to_recordset(coalesce(p_previas, '[]'::jsonb)) as x(
      person_kind text, person_name text, sanctioned_on date, round integer
    )
  ),
  nuevas as (
    select distinct on (s.person_kind, s.person_name, s.sanctioned_on, s.round)
           s.person_kind, s.person_name, s.sanctioned_on, s.round, s.matches_banned, s.reason,
           md5(concat_ws('|', s.person_kind, s.person_name,
                         coalesce(s.sanctioned_on::text, ''), coalesce(s.round::text, ''))) as huella
    from public.ffcv_group_sanctions s
    where s.group_id = p_group_id
      and s.team_code = p_team_code
      and not exists (
        select 1 from previas p
        where p.person_kind = s.person_kind
          and p.person_name = s.person_name
          and p.sanctioned_on is not distinct from s.sanctioned_on
          and p.round is not distinct from s.round
      )
      and (not v_primera or s.sanctioned_on >= current_date - 7)
    order by s.person_kind, s.person_name, s.sanctioned_on, s.round, s.matches_banned desc nulls last
  ),
  destinatarios as (
    select distinct t.id as team_id, t.name as team_name, m.profile_id
    from public.ffcv_groups g
    join public.teams t
      on t.ffcv_season_code      = g.season_code
     and t.ffcv_competition_code = g.competition_code
     and t.ffcv_group_code       = g.group_code
     and t.ffcv_team_code        = p_team_code
    join public.team_staff ts
      on ts.team_id = t.id
     and ts.left_at is null
     and ts.staff_role in ('entrenador_principal', 'entrenador_ayudante',
                           'preparador_fisico', 'delegado', 'coordinador')
    join public.memberships m
      on m.id = ts.membership_id
     and m.left_at is null
    where g.id = p_group_id
  )
  insert into public.notifications (user_id, type, channel, payload, dedupe_key)
  select d.profile_id,
         'ffcv_sanction_new'::public.notification_type,
         c.channel,
         jsonb_build_object(
           'group_id', p_group_id,
           'team_id', d.team_id,
           'team_name', d.team_name,
           'person_kind', s.person_kind,
           'person_name', s.person_name,
           'sanctioned_on', s.sanctioned_on,
           'round', s.round,
           'matches_banned', s.matches_banned,
           'reason', s.reason
         ),
         'ffcv_sanction_new:' || p_group_id::text || ':' || p_team_code || ':' || s.huella
           || ':' || d.profile_id::text || ':' || c.channel::text
  from nuevas s
  cross join destinatarios d
  cross join (values ('in_app'::public.notification_channel),
                     ('push'::public.notification_channel)) as c(channel)
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

comment on function public.ffcv_avisar_sanciones_nuevas(uuid, text, jsonb) is
  'Avisa (in_app + push) al cuerpo tecnico activo del equipo p_team_code (los cinco puestos '
  'de team_staff, coordinador incluido) de cada sancion del grupo que no estaba en '
  'p_previas (misma persona, fecha y jornada). En la primera carga del equipo, solo las de '
  'los ultimos 7 dias. Devuelve las filas de aviso creadas. La llama '
  'ffcv_sustituir_sanciones. SECURITY DEFINER: solo superadmin (42501).';
