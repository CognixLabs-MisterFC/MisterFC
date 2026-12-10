-- El director también hace el cambio de temporada (decisión de Jose, 10-12-2026).
--
-- Las cuatro funciones del rollover (C6 abrir, C7 colocar, C9 quitar, C8 finalizar) se
-- escribieron en junio, antes de que existiera el rol director, y solo dejaban pasar al
-- admin_club. F1B-1 fijó «director = admin_club en TODO el acceso a datos» y la RLS de
-- `seasons` ya lo admite: era un olvido, del mismo tipo que el del CSV de jugadores.
--
-- Cada cuerpo es la definición VIVA de prod (leída el 10-12-2026, igual a la de
-- 20261050000000) con un solo cambio en la guarda: `m.role = 'admin_club'` pasa a
-- `m.role in ('admin_club', 'director')`. Siguen fuera coordinador, entrenadores y
-- familias, y quien está de baja (`left_at is null`). CREATE OR REPLACE conserva los
-- grants. Test: supabase/tests/seasons_rollover_director.sql.

-- ── open_next_season ──
CREATE OR REPLACE FUNCTION public.open_next_season(p_club_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid      uuid := auth.uid();
  v_active   text;
  v_upcoming text;
  v_year     int;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  -- admin_club o director del club (decisión 10-12-2026: el director hace el rollover).
  -- F14B-6: también el superadmin de plataforma.
  if not (public.is_superadmin() or exists (
    select 1 from public.memberships m
     where m.club_id = p_club_id and m.profile_id = v_uid and m.role in ('admin_club', 'director') and m.left_at is null
  )) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  select label into v_active from public.seasons
   where club_id = p_club_id and status = 'active' limit 1;
  if v_active is null then
    raise exception 'no_active_season' using errcode = 'P0001';
  end if;

  -- Reanuda la upcoming si ya existe; si no, créala con el label siguiente.
  select label into v_upcoming from public.seasons
   where club_id = p_club_id and status = 'upcoming' limit 1;

  if v_upcoming is null then
    v_year := left(v_active, 4)::int;  -- 'YYYY-YY' → siguiente: YYYY+1 - (YYYY+2 mod 100)
    v_upcoming := (v_year + 1)::text || '-' || lpad(((v_year + 2) % 100)::text, 2, '0');
    insert into public.seasons (club_id, label, status)
      values (p_club_id, v_upcoming, 'upcoming')
    on conflict (club_id, label) do update set status = 'upcoming', updated_at = now();
  end if;

  -- Clona la estructura de equipos de la activa → upcoming (idempotente por nombre).
  -- NO se tocan los equipos de la activa. La season upcoming ya existe (arriba).
  insert into public.teams (club_id, category_id, season, name, format, color, division)
    select s.club_id, s.category_id, v_upcoming, s.name, s.format, s.color, s.division
      from public.teams s
     where s.club_id = p_club_id
       and s.season = v_active
       and not exists (
         select 1 from public.teams d
          where d.club_id = p_club_id
            and d.season = v_upcoming
            and lower(d.name) = lower(s.name)
       );

  return v_upcoming;
end;
$function$;

-- ── place_players_in_upcoming ──
CREATE OR REPLACE FUNCTION public.place_players_in_upcoming(p_club_id uuid, p_dest_team_id uuid, p_player_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid         uuid := auth.uid();
  v_dest_season text;
  v_placed      int;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  -- admin_club o director del club (decisión 10-12-2026: el director hace el rollover).
  -- F14B-6: también el superadmin de plataforma.
  if not (public.is_superadmin() or exists (
    select 1 from public.memberships m
     where m.club_id = p_club_id and m.profile_id = v_uid and m.role in ('admin_club', 'director') and m.left_at is null
  )) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  -- El equipo destino debe pertenecer al club y a su temporada UPCOMING.
  select t.season into v_dest_season
    from public.teams t
   where t.id = p_dest_team_id and t.club_id = p_club_id;
  if v_dest_season is null then
    raise exception 'dest_team_invalid' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.seasons s
     where s.club_id = p_club_id and s.label = v_dest_season and s.status = 'upcoming'
  ) then
    raise exception 'dest_not_upcoming' using errcode = 'P0001';
  end if;

  -- COLOCA: solo INSERT. Una membresía activa en el equipo destino por cada
  -- jugador del club marcado que aún NO esté activo en ese equipo. Cross-categoría
  -- permitido (no se valida la categoría del origen). NUNCA cierra/modifica nada.
  with ins as (
    insert into public.team_members (player_id, team_id, joined_at)
    select pid, p_dest_team_id, current_date
      from unnest(p_player_ids) as pid
     where exists (
             select 1 from public.players p
              where p.id = pid and p.club_id = p_club_id
           )
       and not exists (
             select 1 from public.team_members tm
              where tm.player_id = pid
                and tm.team_id = p_dest_team_id
                and tm.left_at is null
           )
    returning 1
  )
  select count(*) into v_placed from ins;

  return v_placed;
end;
$function$;

-- ── unplace_player_from_upcoming ──
CREATE OR REPLACE FUNCTION public.unplace_player_from_upcoming(p_club_id uuid, p_team_id uuid, p_player_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid     uuid := auth.uid();
  v_season  text;
  v_deleted int;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  -- admin_club o director del club (decisión 10-12-2026: el director hace el rollover).
  -- F14B-6: también el superadmin de plataforma.
  if not (public.is_superadmin() or exists (
    select 1 from public.memberships m
     where m.club_id = p_club_id and m.profile_id = v_uid and m.role in ('admin_club', 'director') and m.left_at is null
  )) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  -- El equipo debe pertenecer al club.
  select t.season into v_season
    from public.teams t
   where t.id = p_team_id and t.club_id = p_club_id;
  if v_season is null then
    raise exception 'team_invalid' using errcode = 'P0001';
  end if;

  -- GUARD CRÍTICO: solo equipos de una temporada UPCOMING. Si la season del equipo
  -- es active o finalized (o no existe como upcoming) → se rechaza: borrar ahí
  -- sería destruir histórico real.
  if not exists (
    select 1 from public.seasons s
     where s.club_id = p_club_id and s.label = v_season and s.status = 'upcoming'
  ) then
    raise exception 'not_upcoming' using errcode = 'P0001';
  end if;

  -- Borra la colocación ABIERTA. Idempotente: si no estaba colocado, 0 filas.
  -- Nunca toca la membresía de la temporada activa (otro team_id, otra season).
  with del as (
    delete from public.team_members tm
     where tm.player_id = p_player_id
       and tm.team_id   = p_team_id
       and tm.left_at is null
    returning 1
  )
  select count(*) into v_deleted from del;

  return v_deleted;
end;
$function$;

-- ── finalize_active_season ──
CREATE OR REPLACE FUNCTION public.finalize_active_season(p_club_id uuid, p_cutoff date)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid       uuid := auth.uid();
  v_active    text;
  v_upcoming  text;
  v_max_join  date;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  -- admin_club o director del club (decisión 10-12-2026: el director hace el rollover).
  -- F14B-6: también el superadmin de plataforma.
  if not (public.is_superadmin() or exists (
    select 1 from public.memberships m
     where m.club_id = p_club_id and m.profile_id = v_uid and m.role in ('admin_club', 'director') and m.left_at is null
  )) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;

  if p_cutoff is null then
    raise exception 'cutoff_required' using errcode = 'P0001';
  end if;

  select label into v_active from public.seasons
   where club_id = p_club_id and status = 'active' limit 1;
  if v_active is null then
    raise exception 'no_active_season' using errcode = 'P0001';
  end if;

  -- Guard: sin upcoming no hay temporada nueva que activar.
  select label into v_upcoming from public.seasons
   where club_id = p_club_id and status = 'upcoming' limit 1;
  if v_upcoming is null then
    raise exception 'no_upcoming' using errcode = 'P0001';
  end if;

  -- La fecha de corte no puede ser anterior a ninguna alta abierta de la activa
  -- (rompería el CHECK left_at >= joined_at). Se consideran jugadores (team_members)
  -- Y cuerpo técnico (team_staff), porque ahora se cierran ambos. Mensaje limpio.
  select max(j) into v_max_join
    from (
      select tm.joined_at as j
        from public.team_members tm
        join public.teams t on t.id = tm.team_id
       where t.club_id = p_club_id and t.season = v_active and tm.left_at is null
      union all
      select ts.joined_at as j
        from public.team_staff ts
        join public.teams t on t.id = ts.team_id
       where t.club_id = p_club_id and t.season = v_active and ts.left_at is null
    ) q;
  if v_max_join is not null and p_cutoff < v_max_join then
    raise exception 'cutoff_too_early' using errcode = 'P0001';
  end if;

  -- 1. Cierra las membresías abiertas de los equipos de la ACTIVA. Las de la
  --    upcoming (equipos con season = v_upcoming) no entran en el filtro.
  update public.team_members tm
     set left_at = p_cutoff
    from public.teams t
   where tm.team_id = t.id
     and t.club_id = p_club_id
     and t.season = v_active
     and tm.left_at is null;

  -- 1b. Cierra TAMBIÉN las asignaciones de cuerpo técnico abiertas de los equipos
  --     de la ACTIVA (mismo criterio y cutoff que team_members). Antes el staff
  --     quedaba vivo en el equipo saliente y contaminaba los scopes de staff.
  update public.team_staff ts
     set left_at = p_cutoff
    from public.teams t
   where ts.team_id = t.id
     and t.club_id = p_club_id
     and t.season = v_active
     and ts.left_at is null;

  -- 2 + 3. Demoter la activa ANTES de promover la upcoming (índice parcial).
  update public.seasons set status = 'finalized', updated_at = now()
   where club_id = p_club_id and label = v_active and status = 'active';

  update public.seasons set status = 'active', updated_at = now()
   where club_id = p_club_id and label = v_upcoming and status = 'upcoming';

  return v_upcoming;
end;
$function$;
