-- COMPETICIÓN · LOS GRUPOS DE LA FFCV, SUS PARTIDOS, SU CLASIFICACIÓN Y LAS SANCIONES.
--
-- PARA QUÉ. La pantalla «Competición» (decisión de Jose, 19-12-2026) enseña a todo el
-- club, en web y app, la clasificación del grupo de cada equipo, los resultados jornada
-- a jornada y las sanciones. Esta migración es el MODELO; la descarga que lo llena es
-- otra pieza («la fuente de los datos es un detalle que resolveremos aparte»).
--
--   · `ffcv_groups`           — el grupo: temporada + competición + grupo de la FFCV.
--   · `ffcv_group_matches`    — TODOS los partidos del grupo, no solo los nuestros.
--   · `ffcv_group_standings`  — la clasificación, tal cual viene: no se calcula.
--   · `ffcv_group_sanctions`  — las sanciones de los nuestros: jugador, entrenador o
--                               delegado (en fútbol base sancionan a los tres).
--
-- ── TODO CUELGA DEL GRUPO, Y EL GRUPO ES DE TODOS ───────────────────────────────────
-- Ni `club_id` ni `team_id`: es información pública de la FFCV y dos clubes del mismo
-- grupo comparten UNA copia (decisión 1 de Jose, 19-12). El grupo se identifica por sus
-- tres códigos, los mismos que ya guarda cada equipo (`teams.ffcv_season_code`,
-- `ffcv_competition_code`, `ffcv_group_code`, migraciones 20261116 y 20261119). Ese es
-- el único puente entre un club y un grupo.
--
-- ── QUIÉN LO LEE ─────────────────────────────────────────────────────────────────────
-- Un grupo lo lee quien puede ver a un equipo que juega en él: cualquier rol del club
-- (familia, jugador, entrenador, coordinador, dirección) y el seguidor del club. Es el
-- MISMO predicado de la policy viva `teams_select_member` (20261002000000), aplicado al
-- equipo cuyos tres códigos coinciden con los del grupo. El superadmin lo lee siempre:
-- es quien descarga, y puede existir un grupo sin equipo vinculado todavía.
-- Un miembro de otro club, o de un equipo de la misma competición en OTRO grupo, no lo
-- ve: el puente pide los tres códigos, no uno.
--
-- ── QUIÉN LO ESCRIBE ─────────────────────────────────────────────────────────────────
-- Solo el superadmin, como todo lo federado (14-10-2026; 20261122000000).
--   · Los partidos NO tienen policy de DELETE: ninguna fuente borra lo que no trae
--     (decisión b de Jose, 19-12). Se crean y se actualizan por su acta.
--   · La clasificación SÍ se borra, pero solo entera y a la vez que se escribe la nueva:
--     «cada descarga sustituye la clasificación del grupo, sin histórico» (decisión 4).
--     Para eso está `ffcv_sustituir_clasificacion`, que borra e inserta en UNA llamada.
--     Hacerlo en dos peticiones dejaría el grupo sin clasificación si la segunda falla.
--     Es SECURITY INVOKER: no salta la RLS, la usa. Un no-superadmin que la llame choca
--     en el INSERT (42501) y la llamada entera se deshace.
--   · Las sanciones, igual, pero por EQUIPO dentro del grupo: cada descarga sustituye
--     las de nuestro equipo en ese grupo (`ffcv_sustituir_sanciones`), y las de otro
--     equipo del mismo grupo no se tocan.
--
-- ── CERO FILAS ES UN ERROR, NUNCA UN BORRADO ────────────────────────────────────────
-- Decisión de Jose (19-12): «Una descarga que devuelva CERO no debe borrar lo que hay.
-- Si la fuente falla y viene vacía, sustituir deja al equipo sin sanciones y nadie se
-- entera.» Las dos funciones de sustituir LANZAN (22023) con un array vacío y no tocan
-- nada; la descarga lo cuenta como fallo. Consecuencia que se acepta: por esta vía no se
-- puede vaciar la clasificación ni las sanciones de un equipo.
--
-- ── RESALTAR A NUESTRO EQUIPO: POR CÓDIGO, NUNCA POR NOMBRE ─────────────────────────
-- Cada partido y cada fila de la clasificación guardan el NOMBRE (siempre) y el CÓDIGO
-- FFCV del equipo (cuando la fuente lo trae). La pantalla resalta comparando el código
-- con `teams.ffcv_team_code`; sin código no se resalta (decisión 2 de Jose, 19-12).
--
-- ── LO QUE SE COMPRUEBA Y LO QUE NO ─────────────────────────────────────────────────
-- Los CHECK atan lo que no puede ser verdad venga de donde venga: un partido con un solo
-- gol puesto, uno «jugado» sin resultado, una jornada 0, un recuento negativo. NO se
-- comprueba que PJ = G + E + P ni que los puntos cuadren: la clasificación se guarda tal
-- cual viene, y una sanción federativa puede quitar puntos (por eso pueden ser < 0).
-- La fecha y la hora van separadas: una fuente puede traer el día sin la hora, y meter
-- una hora de relleno en un timestamptz la haría pasar por verdadera.
--
-- Las sanciones guardan el nombre tal cual viene, SIN enlazarlo a la ficha de nuestro
-- jugador (decisión 3 de Jose, 19-12): enlazar por nombre falla con tildes y apellidos
-- repetidos. Lo que dice que el sancionado es «nuestro» es el código FFCV del equipo.
--
-- Suite: supabase/tests/competicion_grupos_ffcv.sql

create table public.ffcv_groups (
  id               uuid primary key default gen_random_uuid(),
  season_code      text not null,
  competition_code text not null,
  group_code       text not null,
  created_at       timestamptz not null default now(),
  constraint ffcv_groups_season_code_format      check (season_code ~ '^[0-9]{1,20}$'),
  constraint ffcv_groups_competition_code_format check (competition_code ~ '^[0-9]{1,20}$'),
  constraint ffcv_groups_group_code_format       check (group_code ~ '^[0-9]{1,20}$'),
  constraint ffcv_groups_codes_uniq unique (season_code, competition_code, group_code)
);

comment on table public.ffcv_groups is
  'Un grupo de la FFCV (temporada + competicion + grupo). Informacion publica y '
  'COMPARTIDA: no es de ningun club. Un club llega a el por los tres codigos de sus '
  'equipos (teams.ffcv_*_code). Lo lee quien puede ver un equipo del grupo; lo escribe '
  'el superadmin. Decision de Jose, 19-12-2026.';

create table public.ffcv_group_matches (
  id              uuid primary key default gen_random_uuid(),
  group_id        uuid not null references public.ffcv_groups(id) on delete cascade,
  acta_code       text not null,
  round           integer not null,
  match_date      date,
  kickoff_time    time,
  home_team_code  text,
  home_team_name  text not null,
  away_team_code  text,
  away_team_name  text not null,
  home_goals      integer,
  away_goals      integer,
  status          text not null,
  updated_at      timestamptz not null default now(),
  constraint ffcv_group_matches_acta_not_blank check (btrim(acta_code) <> ''),
  constraint ffcv_group_matches_acta_uniq unique (group_id, acta_code),
  constraint ffcv_group_matches_round_positive check (round > 0),
  constraint ffcv_group_matches_home_code_format check (
    home_team_code is null or home_team_code ~ '^[0-9]{1,20}$'
  ),
  constraint ffcv_group_matches_away_code_format check (
    away_team_code is null or away_team_code ~ '^[0-9]{1,20}$'
  ),
  constraint ffcv_group_matches_names_not_blank check (
    btrim(home_team_name) <> '' and btrim(away_team_name) <> ''
  ),
  constraint ffcv_group_matches_status_valid check (
    status in ('pendiente', 'jugado', 'aplazado', 'suspendido')
  ),
  constraint ffcv_group_matches_goals_non_negative check (
    coalesce(home_goals, 0) >= 0 and coalesce(away_goals, 0) >= 0
  ),
  constraint ffcv_group_matches_goals_both_or_none check (
    (home_goals is null) = (away_goals is null)
  ),
  constraint ffcv_group_matches_played_has_result check (
    status <> 'jugado' or home_goals is not null
  ),
  constraint ffcv_group_matches_time_needs_date check (
    kickoff_time is null or match_date is not null
  )
);

comment on table public.ffcv_group_matches is
  'Todos los partidos de un grupo de la FFCV, no solo los nuestros. Clave natural: el '
  'acta dentro del grupo. Sin DELETE: ninguna fuente borra lo que no trae (decision b de '
  'Jose, 19-12-2026).';
comment on column public.ffcv_group_matches.home_team_code is
  'Codigo FFCV del local, si la fuente lo trae. Es lo que usa la pantalla para resaltar '
  'a nuestro equipo; sin codigo NO se resalta (nunca por nombre).';
comment on column public.ffcv_group_matches.kickoff_time is
  'Hora local de Espana, sin huso. NULL = la fuente no la trae (nunca una hora de relleno).';

create index ffcv_group_matches_group_round_idx
  on public.ffcv_group_matches (group_id, round);

create table public.ffcv_group_standings (
  group_id      uuid not null references public.ffcv_groups(id) on delete cascade,
  position      integer not null,
  team_code     text,
  team_name     text not null,
  played        integer not null,
  won           integer not null,
  drawn         integer not null,
  lost          integer not null,
  goals_for     integer not null,
  goals_against integer not null,
  points        integer not null,
  updated_at    timestamptz not null default now(),
  primary key (group_id, position),
  constraint ffcv_group_standings_position_positive check (position > 0),
  constraint ffcv_group_standings_team_code_format check (
    team_code is null or team_code ~ '^[0-9]{1,20}$'
  ),
  constraint ffcv_group_standings_name_not_blank check (btrim(team_name) <> ''),
  constraint ffcv_group_standings_counts_non_negative check (
    played >= 0 and won >= 0 and drawn >= 0 and lost >= 0
    and goals_for >= 0 and goals_against >= 0
  )
);

comment on table public.ffcv_group_standings is
  'La clasificacion de un grupo, TAL CUAL VIENE: no se calcula ni se cuadra (los puntos '
  'pueden ser negativos por una sancion). Cada descarga la sustituye entera con '
  'ffcv_sustituir_clasificacion; sin historico (decision 4 de Jose, 19-12-2026).';

create unique index ffcv_group_standings_team_code_uniq
  on public.ffcv_group_standings (group_id, team_code)
  where team_code is not null;

create table public.ffcv_group_sanctions (
  id             uuid primary key default gen_random_uuid(),
  group_id       uuid not null references public.ffcv_groups(id) on delete cascade,
  team_code      text not null,
  person_kind    text not null,
  person_name    text not null,
  sanctioned_on  date,
  matches_banned integer,
  reason         text,
  updated_at     timestamptz not null default now(),
  constraint ffcv_group_sanctions_team_code_format check (team_code ~ '^[0-9]{1,20}$'),
  constraint ffcv_group_sanctions_person_kind_valid check (
    person_kind in ('jugador', 'entrenador', 'delegado')
  ),
  constraint ffcv_group_sanctions_name_not_blank check (btrim(person_name) <> ''),
  constraint ffcv_group_sanctions_matches_positive check (
    matches_banned is null or matches_banned > 0
  )
);

comment on table public.ffcv_group_sanctions is
  'Sanciones de los nuestros en un grupo de la FFCV: jugador, entrenador o delegado. El '
  'nombre va tal cual viene, sin enlazar a la ficha (decision de Jose, 19-12-2026). Cada '
  'descarga sustituye las de un equipo con ffcv_sustituir_sanciones.';
comment on column public.ffcv_group_sanctions.team_code is
  'Codigo FFCV de nuestro equipo: es lo que dice que el sancionado es nuestro.';

create index ffcv_group_sanctions_group_team_idx
  on public.ffcv_group_sanctions (group_id, team_code);

-- ── El puente club → grupo ───────────────────────────────────────────────────────────
create or replace function public.user_can_read_ffcv_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.ffcv_groups g
    join public.teams t
      on t.ffcv_season_code      = g.season_code
     and t.ffcv_competition_code = g.competition_code
     and t.ffcv_group_code       = g.group_code
    join public.categories c on c.id = t.category_id
    where g.id = p_group_id
      and (public.user_role_in_club(c.club_id) is not null
           or public.is_spectator_of_club(c.club_id))
  );
$$;

comment on function public.user_can_read_ffcv_group(uuid) is
  'TRUE si el user actual puede leer ese grupo de la FFCV: superadmin, o quien ve (con '
  'el predicado de teams_select_member) un equipo cuyos TRES codigos FFCV coinciden con '
  'los del grupo. Cualquier rol del club y el seguidor del club.';

revoke all on function public.user_can_read_ffcv_group(uuid) from public;
grant execute on function public.user_can_read_ffcv_group(uuid) to authenticated;

-- ── Sustituir la clasificación entera, en una sola llamada ──────────────────────────
create or replace function public.ffcv_sustituir_clasificacion(
  p_group_id uuid,
  p_filas    jsonb
)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  if jsonb_typeof(p_filas) is distinct from 'array' then
    raise exception 'p_filas debe ser un array json' using errcode = '22023';
  end if;
  -- Cero filas es una descarga rota, no una clasificación vacía (decisión de Jose, 19-12).
  if jsonb_array_length(p_filas) = 0 then
    raise exception 'clasificacion vacia: no se sustituye' using errcode = '22023';
  end if;

  delete from public.ffcv_group_standings where group_id = p_group_id;

  insert into public.ffcv_group_standings (
    group_id, position, team_code, team_name, played, won, drawn, lost,
    goals_for, goals_against, points
  )
  select p_group_id, f.position, f.team_code, f.team_name, f.played, f.won, f.drawn,
         f.lost, f.goals_for, f.goals_against, f.points
  from jsonb_to_recordset(p_filas) as f(
    position integer, team_code text, team_name text, played integer, won integer,
    drawn integer, lost integer, goals_for integer, goals_against integer, points integer
  );
  get diagnostics n = row_count;
  return n;
end;
$$;

comment on function public.ffcv_sustituir_clasificacion(uuid, jsonb) is
  'Sustituye la clasificacion de un grupo: borra la que hay e inserta p_filas, todo en '
  'la misma transaccion. Con p_filas vacio LANZA (22023) y no toca nada. SECURITY '
  'INVOKER: la RLS decide (solo superadmin). Devuelve las filas insertadas.';

revoke all on function public.ffcv_sustituir_clasificacion(uuid, jsonb) from public;
grant execute on function public.ffcv_sustituir_clasificacion(uuid, jsonb) to authenticated;

-- ── Sustituir las sanciones de un equipo del grupo, en una sola llamada ─────────────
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
  n integer;
begin
  if jsonb_typeof(p_filas) is distinct from 'array' then
    raise exception 'p_filas debe ser un array json' using errcode = '22023';
  end if;
  -- Cero filas es una descarga rota, no un equipo sin sanciones (decisión de Jose, 19-12).
  if jsonb_array_length(p_filas) = 0 then
    raise exception 'sanciones vacias: no se sustituye' using errcode = '22023';
  end if;

  delete from public.ffcv_group_sanctions
   where group_id = p_group_id and team_code = p_team_code;

  -- El equipo lo pone el parámetro, no cada fila: una fila no puede colarse en otro equipo.
  insert into public.ffcv_group_sanctions (
    group_id, team_code, person_kind, person_name, sanctioned_on, matches_banned, reason
  )
  select p_group_id, p_team_code, f.person_kind, f.person_name, f.sanctioned_on,
         f.matches_banned, f.reason
  from jsonb_to_recordset(p_filas) as f(
    person_kind text, person_name text, sanctioned_on date, matches_banned integer,
    reason text
  );
  get diagnostics n = row_count;
  return n;
end;
$$;

comment on function public.ffcv_sustituir_sanciones(uuid, text, jsonb) is
  'Sustituye las sanciones de UN equipo (p_team_code) en un grupo: borra las suyas e '
  'inserta p_filas, en la misma transaccion; las de otros equipos no se tocan. Con '
  'p_filas vacio LANZA (22023) y no toca nada. SECURITY INVOKER: solo superadmin.';

revoke all on function public.ffcv_sustituir_sanciones(uuid, text, jsonb) from public;
grant execute on function public.ffcv_sustituir_sanciones(uuid, text, jsonb) to authenticated;

-- ── RLS ──────────────────────────────────────────────────────────────────────────────
alter table public.ffcv_groups          enable row level security;
alter table public.ffcv_group_matches   enable row level security;
alter table public.ffcv_group_standings enable row level security;
alter table public.ffcv_group_sanctions enable row level security;

create policy ffcv_groups_select on public.ffcv_groups
  for select to authenticated using (public.user_can_read_ffcv_group(id));
create policy ffcv_groups_insert_superadmin on public.ffcv_groups
  for insert to authenticated with check (public.is_superadmin());
create policy ffcv_groups_update_superadmin on public.ffcv_groups
  for update to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

create policy ffcv_group_matches_select on public.ffcv_group_matches
  for select to authenticated using (public.user_can_read_ffcv_group(group_id));
create policy ffcv_group_matches_insert_superadmin on public.ffcv_group_matches
  for insert to authenticated with check (public.is_superadmin());
create policy ffcv_group_matches_update_superadmin on public.ffcv_group_matches
  for update to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

create policy ffcv_group_standings_select on public.ffcv_group_standings
  for select to authenticated using (public.user_can_read_ffcv_group(group_id));
create policy ffcv_group_standings_insert_superadmin on public.ffcv_group_standings
  for insert to authenticated with check (public.is_superadmin());
create policy ffcv_group_standings_delete_superadmin on public.ffcv_group_standings
  for delete to authenticated using (public.is_superadmin());

create policy ffcv_group_sanctions_select on public.ffcv_group_sanctions
  for select to authenticated using (public.user_can_read_ffcv_group(group_id));
create policy ffcv_group_sanctions_insert_superadmin on public.ffcv_group_sanctions
  for insert to authenticated with check (public.is_superadmin());
create policy ffcv_group_sanctions_delete_superadmin on public.ffcv_group_sanctions
  for delete to authenticated using (public.is_superadmin());

-- Sin nada para anon: ni grant ni policy.
revoke all on public.ffcv_groups          from anon;
revoke all on public.ffcv_group_matches   from anon;
revoke all on public.ffcv_group_standings from anon;
revoke all on public.ffcv_group_sanctions from anon;
