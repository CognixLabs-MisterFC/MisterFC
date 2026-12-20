-- Competición — el AVISO DE SANCIÓN NUEVA (decisiones de Jose, 20-12 y 21-12-2026).
--
-- QUÉ HACE. Cuando una carga de sanciones de un equipo trae una sanción que antes no
-- estaba, se avisa al CUERPO TÉCNICO de ese equipo: los cuatro puestos de `team_staff`
-- (entrenador principal, ayudante, preparador físico y delegado), activos en el equipo y
-- en el club. Una fila `in_app` (la campana, al momento) y una `push` por persona y
-- sanción; el push lo envía el drenador diario de las 8:00 (no es un tipo perecedero).
-- A la familia y al jugador NO: las sanciones no están enlazadas a la ficha del jugador
-- y casar por nombre podría mandar la sanción de un menor a otra familia. Eso llegará
-- cuando el jugador tenga su código FFCV.
--
-- DÓNDE SALTA. Dentro de `ffcv_sustituir_sanciones`, por la que pasa TODA carga de
-- sanciones: antes de borrar, apunta las que había; después de insertar, llama a
-- `ffcv_avisar_sanciones_nuevas` con esa lista. Así funcionará el día que exista la
-- descarga, sin tocar nada más.
--
-- QUÉ ES «NUEVA». La que no estaba antes con la MISMA persona (tipo + nombre), fecha y
-- jornada. Un cambio en una que ya estaba (otros partidos de castigo, otro motivo) no
-- avisa. Y la `dedupe_key` lleva esa identidad: una sanción que desaparece de la FFCV
-- y vuelve no avisa dos veces.
--
-- LA PRIMERA CARGA de un equipo en un grupo avisa SOLO de las sanciones de los últimos
-- 7 días (`sanctioned_on`); las antiguas entran en silencio. Sin esto, la primera
-- descarga avisaría de golpe de todo lo de la temporada. Y no puede ser «la primera, en
-- silencio» a secas: una carga sin sanciones no se guarda (lanza 22023, decisión del
-- 19-12), así que la primera vez que se guardan sanciones de un equipo puede ser su
-- primera sanción de la temporada, y esa tiene que avisar. Qué equipos ya tuvieron su
-- primera carga lo dice `ffcv_group_sanction_loads`. Una sanción sin fecha en la
-- primera carga cuenta como antigua.
--
-- UN AVISO FALLIDO NO TUMBA LA CARGA. La llamada va en un BEGIN ... EXCEPTION: si el
-- aviso falla, se revierte SOLO el aviso (y la marca de primera carga, que va dentro) y
-- queda un WARNING; las sanciones se guardan igual. Una sanción sin avisar es leve; una
-- carga de sanciones perdida por un aviso, no.
--
-- POR QUÉ SECURITY DEFINER. `notifications` no tiene policy de INSERT: solo escribe en
-- ella el dueño. La función comprueba `is_superadmin()` ANTES de nada (42501 si no).

-- La función que se reescribe tiene que ser la que se leyó de producción (20261139):
-- si alguien la cambió entre medias, esta migración no la pisa.
do $$
declare v text;
begin
  select md5(prosrc) into v from pg_proc
   where oid = 'public.ffcv_sustituir_sanciones(uuid,text,jsonb)'::regprocedure;
  if v is distinct from 'e3379242cab8c2ffc84ffc7b89aab6c1' then
    raise exception 'ffcv_sustituir_sanciones no es la que se leyó (md5 %): no se reescribe', v;
  end if;
end $$;

-- ── La marca de primera carga ────────────────────────────────────────────────
create table public.ffcv_group_sanction_loads (
  group_id        uuid not null references public.ffcv_groups(id) on delete cascade,
  team_code       text not null,
  first_loaded_at timestamptz not null default now(),
  primary key (group_id, team_code)
);

comment on table public.ffcv_group_sanction_loads is
  'Que equipos (por codigo FFCV) de un grupo ya tuvieron su primera carga de sanciones. '
  'La primera carga solo avisa de las sanciones de los ultimos 7 dias (decision de Jose, '
  '21-12-2026). La escribe solo ffcv_avisar_sanciones_nuevas (SECURITY DEFINER).';

-- Nadie la lee ni la escribe desde fuera: RLS sin policies y sin privilegios.
alter table public.ffcv_group_sanction_loads enable row level security;
revoke all on public.ffcv_group_sanction_loads from public, anon, authenticated;

-- ── El aviso ─────────────────────────────────────────────────────────────────
create function public.ffcv_avisar_sanciones_nuevas(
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
                           'preparador_fisico', 'delegado')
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
  'Avisa (in_app + push) al cuerpo tecnico activo del equipo p_team_code de cada sancion '
  'del grupo que no estaba en p_previas (misma persona, fecha y jornada). En la primera '
  'carga del equipo, solo las de los ultimos 7 dias. Devuelve las filas de aviso creadas. '
  'La llama ffcv_sustituir_sanciones. SECURITY DEFINER: solo superadmin (42501).';

revoke all on function public.ffcv_avisar_sanciones_nuevas(uuid, text, jsonb) from public, anon;
grant execute on function public.ffcv_avisar_sanciones_nuevas(uuid, text, jsonb) to authenticated;

-- ── La carga, que ahora avisa ────────────────────────────────────────────────
-- El cuerpo de 20261139 entero, más: apuntar las previas antes del DELETE y avisar
-- después del INSERT, aislado. CREATE OR REPLACE conserva los permisos.
create or replace function public.ffcv_sustituir_sanciones(
  p_group_id  uuid,
  p_team_code text,
  p_filas     jsonb
)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  n        integer;
  v_previas jsonb;
begin
  if jsonb_typeof(p_filas) is distinct from 'array' then
    raise exception 'p_filas debe ser un array json' using errcode = '22023';
  end if;
  -- Cero filas es una descarga rota, no un equipo sin sanciones (decisión de Jose, 19-12).
  if jsonb_array_length(p_filas) = 0 then
    raise exception 'sanciones vacias: no se sustituye' using errcode = '22023';
  end if;

  -- Las que había, para saber después cuáles son nuevas (aviso, decisión 20-12).
  select coalesce(jsonb_agg(jsonb_build_object(
           'person_kind', person_kind, 'person_name', person_name,
           'sanctioned_on', sanctioned_on, 'round', round)), '[]'::jsonb)
    into v_previas
    from public.ffcv_group_sanctions
   where group_id = p_group_id and team_code = p_team_code;

  delete from public.ffcv_group_sanctions
   where group_id = p_group_id and team_code = p_team_code;

  -- El equipo lo pone el parámetro, no cada fila: una fila no puede colarse en otro equipo.
  insert into public.ffcv_group_sanctions (
    group_id, team_code, person_kind, person_name, sanctioned_on, matches_banned, reason,
    round
  )
  select p_group_id, p_team_code, f.person_kind, f.person_name, f.sanctioned_on,
         f.matches_banned, f.reason, f.round
  from jsonb_to_recordset(p_filas) as f(
    person_kind text, person_name text, sanctioned_on date, matches_banned integer,
    reason text, round integer
  );
  get diagnostics n = row_count;

  -- Un aviso fallido no tumba la carga: se revierte solo el aviso y queda un WARNING.
  begin
    perform public.ffcv_avisar_sanciones_nuevas(p_group_id, p_team_code, v_previas);
  exception
    when others then
      raise warning 'ffcv_avisar_sanciones_nuevas fallo (grupo %, equipo %): %',
        p_group_id, p_team_code, sqlerrm;
  end;

  return n;
end;
$$;

comment on function public.ffcv_sustituir_sanciones(uuid, text, jsonb) is
  'Sustituye las sanciones de UN equipo (p_team_code) en un grupo: borra las suyas e '
  'inserta p_filas, en la misma transaccion; las de otros equipos no se tocan. Con '
  'p_filas vacio LANZA (22023) y no toca nada. Cada fila puede traer round (jornada) o '
  'no. Despues avisa al cuerpo tecnico de las sanciones nuevas '
  '(ffcv_avisar_sanciones_nuevas); si el aviso falla, la carga sigue. SECURITY INVOKER: '
  'solo superadmin.';
