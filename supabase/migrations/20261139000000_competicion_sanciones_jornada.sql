-- COMPETICIÓN · LA JORNADA DE UNA SANCIÓN.
--
-- PARA QUÉ. La pestaña «Sanciones» de la pantalla de un equipo filtra por jornada y por
-- persona (decisión de Jose, 20-12-2026). La tabla guardaba la fecha, los partidos y el
-- motivo, pero no la jornada. Decisión de Jose: «b, la columna de jornada que puede quedar
-- vacía. Y si la FFCV no la da, que el filtro por jornada no se muestre en vez de enseñar
-- «sin jornada».»
--
--   · `ffcv_group_sanctions.round`: la jornada, o NULL si la fuente no la trae. NUNCA se
--     deduce de la fecha: el comité sanciona días después del partido y, con aplazados,
--     la deducción caería en la jornada equivocada.
--   · `ffcv_sustituir_sanciones` lee también `round` de cada fila. Se reescribe desde su
--     definición VIVA (leída en prod el 20-12-2026, md5 del cuerpo 3c5380eb…, igual a la
--     de 20261136). El único cambio es la columna nueva en el INSERT y en el recordset. Una
--     fila sin `round` entra con NULL, como hasta ahora.
--
-- Suite: supabase/tests/competicion_sanciones_jornada.sql

-- La función que se reescribe tiene que ser la que se leyó. Si alguien la cambió entre
-- medias, esta migración no la pisa.
do $$
declare v text;
begin
  select md5(prosrc) into v from pg_proc
   where oid = 'public.ffcv_sustituir_sanciones(uuid,text,jsonb)'::regprocedure;
  if v is distinct from '3c5380ebe84367151182cb8a928e4f16' then
    raise exception 'ffcv_sustituir_sanciones no es la que se leyó (md5 %): no se reescribe', v;
  end if;
end $$;

alter table public.ffcv_group_sanctions
  add column round integer,
  add constraint ffcv_group_sanctions_round_positive check (round is null or round > 0);

comment on column public.ffcv_group_sanctions.round is
  'Jornada de la sancion, si la fuente la trae; NULL si no (nunca deducida de la fecha). '
  'Sin ninguna jornada, la pantalla no ensena el filtro por jornada. Decision de Jose, '
  '20-12-2026.';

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
  return n;
end;
$$;

comment on function public.ffcv_sustituir_sanciones(uuid, text, jsonb) is
  'Sustituye las sanciones de UN equipo (p_team_code) en un grupo: borra las suyas e '
  'inserta p_filas, en la misma transaccion; las de otros equipos no se tocan. Con '
  'p_filas vacio LANZA (22023) y no toca nada. Cada fila puede traer round (jornada) o '
  'no. SECURITY INVOKER: solo superadmin.';
