-- COMPETICIÓN · GUARDAR UN PARTIDO DEL GRUPO, Y EMPAREJAR LOS PROVISIONALES.
--
-- PARA QUÉ. El 20-12-2026 se cargaron a mano los 63 partidos del grupo del Infantil B
-- («Segona Infantil València - Grup 12») para ver Competición con datos. No traen el
-- acta de la FFCV: van con un acta inventada, `PROVISIONAL-J<jornada>-<n>`. La descarga
-- real identifica cada partido por su acta y nunca borra partidos (decisión b de Jose,
-- 19-12), así que sin esto los metería otra vez, duplicados.
--
-- Decisión de Jose (20-12): «al importar, si no encuentra el partido por su acta, que lo
-- busque por jornada + equipo local + equipo visitante dentro del grupo y lo ACTUALICE con
-- el acta real, en vez de crear uno nuevo». Y: «por código y si no por nombre normalizado,
-- y la búsqueda por jornada solo para las actas PROVISIONAL-».
--
-- `ffcv_guardar_partido` guarda UN partido, en este orden:
--   1. Por su acta, dentro del grupo: si está, lo actualiza            → 'por_acta'.
--   2. Si no, entre los partidos del grupo con acta `PROVISIONAL-`, el de la misma
--      jornada, mismo local y mismo visitante: lo actualiza, acta real incluida
--                                                                      → 'por_jornada'.
--   3. Si no, lo crea                                                   → 'creado'.
--
-- ── EL MISMO EQUIPO ──────────────────────────────────────────────────────────────────
-- Si los DOS lados traen código FFCV, decide el código (y dos códigos distintos son dos
-- equipos aunque se llamen igual). Si a alguno le falta, decide el nombre normalizado:
-- sin mayúsculas, sin tildes (`public.unaccent`, la que ya usa el repo) y sin espacios
-- sobrantes. Los provisionales solo llevan el código del Fonteta B; los otros 13 van por
-- nombre. Si la FFCV escribe un nombre distinto de como se copió, ese partido no empareja y
-- se crea: es el riesgo que se aceptó.
--
-- ── SOLO LOS PROVISIONALES ───────────────────────────────────────────────────────────
-- El paso 2 no mira partidos con acta real: un partido anulado y repetido con otra acta es
-- otro partido, no una corrección del primero.
-- Dos provisionales que emparejan con el mismo partido es una carga a mano mal hecha: la
-- función LANZA y no toca nada, en vez de elegir uno al azar.
--
-- ── QUIÉN ────────────────────────────────────────────────────────────────────────────
-- Solo el superadmin, como todo lo federado. SECURITY INVOKER, como las de sustituir. Lo
-- comprueba al empezar y lanza 42501: sin eso, quien LEE el grupo (cualquier rol del club)
-- encontraría un provisional en el paso 2, la RLS dejaría su UPDATE en 0 filas en silencio
-- y la función diría 'por_jornada' sin haber escrito nada.
--
-- Suite: supabase/tests/competicion_guardar_partido.sql

create or replace function public.ffcv_guardar_partido(
  p_group_id       uuid,
  p_acta_code      text,
  p_round          integer,
  p_match_date     date,
  p_kickoff_time   time,
  p_home_team_code text,
  p_home_team_name text,
  p_away_team_code text,
  p_away_team_name text,
  p_home_goals     integer,
  p_away_goals     integer,
  p_status         text
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_id  uuid;
  v_ids uuid[];
begin
  if public.is_superadmin() is not true then
    raise exception 'solo el superadmin guarda partidos de la FFCV' using errcode = '42501';
  end if;

  -- 1 · Por su acta.
  select m.id into v_id
    from public.ffcv_group_matches m
   where m.group_id = p_group_id and m.acta_code = p_acta_code
   for update;

  if v_id is null then
    -- 2 · Un provisional de la misma jornada, mismo local y mismo visitante.
    select array_agg(m.id) into v_ids
      from public.ffcv_group_matches m
     where m.group_id = p_group_id
       and left(m.acta_code, 12) = 'PROVISIONAL-'
       and m.round = p_round
       and case
             when m.home_team_code is not null and p_home_team_code is not null
               then m.home_team_code = p_home_team_code
             else lower(public.unaccent(btrim(regexp_replace(m.home_team_name, '\s+', ' ', 'g'))))
                = lower(public.unaccent(btrim(regexp_replace(p_home_team_name, '\s+', ' ', 'g'))))
           end
       and case
             when m.away_team_code is not null and p_away_team_code is not null
               then m.away_team_code = p_away_team_code
             else lower(public.unaccent(btrim(regexp_replace(m.away_team_name, '\s+', ' ', 'g'))))
                = lower(public.unaccent(btrim(regexp_replace(p_away_team_name, '\s+', ' ', 'g'))))
           end;

    if cardinality(v_ids) > 1 then
      raise exception 'acta %: % partidos provisionales emparejan con él; no se toca ninguno',
        p_acta_code, cardinality(v_ids) using errcode = '21000';
    end if;

    if cardinality(v_ids) = 1 then
      update public.ffcv_group_matches
         set acta_code      = p_acta_code,
             round          = p_round,
             match_date     = p_match_date,
             kickoff_time   = p_kickoff_time,
             home_team_code = p_home_team_code,
             home_team_name = p_home_team_name,
             away_team_code = p_away_team_code,
             away_team_name = p_away_team_name,
             home_goals     = p_home_goals,
             away_goals     = p_away_goals,
             status         = p_status,
             updated_at     = now()
       where id = v_ids[1];
      return 'por_jornada';
    end if;

    -- 3 · Ni por acta ni provisional: es un partido nuevo.
    insert into public.ffcv_group_matches (
      group_id, acta_code, round, match_date, kickoff_time, home_team_code, home_team_name,
      away_team_code, away_team_name, home_goals, away_goals, status
    ) values (
      p_group_id, p_acta_code, p_round, p_match_date, p_kickoff_time, p_home_team_code,
      p_home_team_name, p_away_team_code, p_away_team_name, p_home_goals, p_away_goals, p_status
    );
    return 'creado';
  end if;

  update public.ffcv_group_matches
     set round          = p_round,
         match_date     = p_match_date,
         kickoff_time   = p_kickoff_time,
         home_team_code = p_home_team_code,
         home_team_name = p_home_team_name,
         away_team_code = p_away_team_code,
         away_team_name = p_away_team_name,
         home_goals     = p_home_goals,
         away_goals     = p_away_goals,
         status         = p_status,
         updated_at     = now()
   where id = v_id;
  return 'por_acta';
end;
$$;

comment on function public.ffcv_guardar_partido(
  uuid, text, integer, date, time, text, text, text, text, integer, integer, text
) is
  'Guarda un partido de un grupo de la FFCV: por su acta; si no, empareja un partido '
  'PROVISIONAL- de la misma jornada, local y visitante (codigo si ambos lo traen, si no '
  'nombre normalizado) y le pone el acta real; si no, lo crea. Devuelve por_acta | '
  'por_jornada | creado. Dos provisionales emparejados: lanza (21000). Solo superadmin '
  '(42501). Decision de Jose, 20-12-2026.';

revoke all on function public.ffcv_guardar_partido(
  uuid, text, integer, date, time, text, text, text, text, integer, integer, text
) from public;
grant execute on function public.ffcv_guardar_partido(
  uuid, text, integer, date, time, text, text, text, text, integer, integer, text
) to authenticated;
