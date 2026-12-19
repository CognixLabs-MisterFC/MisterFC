-- FFCV · LA FUENTE DE CADA CLUB Y EL REGISTRO DE CADA DESCARGA.
--
-- PARA QUÉ. El portal de la FFCV en /platform (decisión de Jose, 19-12-2026) tiene seis
-- secciones —partidos, resultados, clasificaciones, horarios, campos, sanciones—, cada una
-- con su botón de descarga, y DOS fuentes posibles: la web del club mientras no haya
-- códigos de la FFCV, y la API de la FFCV cuando los haya. «El cambio de fuente debe ser
-- un ajuste, no reescribir nada.» El lector de las dos fuentes ya está en core (#864).
-- Esta migración guarda las dos cosas que la pantalla necesita y hoy no tienen sitio:
--
--   · `ffcv_club_sources` — QUÉ fuente usa cada club. Ese es el ajuste: una fila.
--   · `ffcv_sync_runs`    — QUÉ se descargó, cuándo, con qué fuente y cómo acabó. Es lo
--                           que pinta la pantalla en cada sección (la última descarga).
--
-- ── LO QUE NO ESTÁ, Y POR QUÉ ────────────────────────────────────────────────────────
-- No hay tablas para resultados del grupo, clasificaciones ni sanciones. Ninguna de las
-- dos fuentes las cubre hoy: la web del club no las publica (medido el 19-12-2026 en
-- /partidos: solo nuestros partidos, sin clasificación ni sanciones), y la API de la FFCV
-- contesta 403 desde el 19-12 por una protección anti-bot que no se debe sortear. Sus
-- columnas saldrían de imaginar un payload que nadie ha medido. Llegarán con su propia
-- migración el día que una fuente las traiga; hasta entonces la pantalla las enseña
-- desactivadas. Los partidos, los horarios y los campos se escriben en `events`, que ya
-- tiene sus columnas (20261116000000, 20261117000000).
--
-- ── SOLO SUPERADMIN, EN LAS DOS ──────────────────────────────────────────────────────
-- Importar lo federado es del superadmin (14-10-2026; trigger 20261122000000). Las dos
-- tablas son de la consola de plataforma y nadie más las necesita: leer, crear y
-- actualizar exigen `is_superadmin()`. No hay policy de DELETE: el registro no se borra
-- desde la app y una fuente no se «quita», se cambia. Al borrar un club se van con él.
--
-- ── LA URL DE LA WEB DEL CLUB ────────────────────────────────────────────────────────
-- El servidor la descarga, así que el CHECK la deja en un ORIGEN https y nada más
-- (`https://udfonteta.es`, sin ruta): el lector le pone `/partidos` detrás. Una ruta o un
-- http:// se rechazan aquí y no como una descarga rara tres semanas después. Elegir
-- `web_club` sin URL también se rechaza: sería una fuente que no puede leer nada.
--
-- ── EL REGISTRO NO SE QUEDA «EN CURSO» SIN QUE SE NOTE ──────────────────────────────
-- Una descarga nace `running` y se cierra en `ok`, `partial` o `failed` con su hora de
-- fin. El CHECK ata las dos cosas: no hay una terminada sin fin ni una en curso con fin.
-- Si la invocación muere a mitad, la fila se queda `running` para siempre; eso no lo
-- puede arreglar la base, y es la pantalla la que la enseña como interrumpida cuando
-- lleva demasiado tiempo así.
--
-- Suite: supabase/tests/ffcv_fuente_del_club_y_registro.sql

create table public.ffcv_club_sources (
  club_id      uuid primary key references public.clubs(id) on delete cascade,
  source       text not null,
  web_base_url text,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.profiles(id) on delete set null,
  constraint ffcv_club_sources_source_valid check (source in ('web_club', 'api_ffcv')),
  constraint ffcv_club_sources_web_url_is_origin check (
    web_base_url is null or web_base_url ~ '^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$'
  ),
  constraint ffcv_club_sources_web_needs_url check (
    source <> 'web_club' or web_base_url is not null
  )
);

comment on table public.ffcv_club_sources is
  'La fuente de los datos federados de cada club: web_club (la web del club, JSON '
  'incrustado) o api_ffcv (la API de la FFCV). Una fila por club; sin fila, el club no '
  'tiene fuente elegida. Solo superadmin. Decision de Jose, 19-12-2026: cambiar de '
  'fuente es un ajuste, no reescribir nada.';
comment on column public.ffcv_club_sources.web_base_url is
  'Origen https de la web del club, sin ruta (p.ej. https://udfonteta.es). El lector '
  'le anade /partidos. Obligatoria si source = web_club.';

create table public.ffcv_sync_runs (
  id           uuid primary key default gen_random_uuid(),
  club_id      uuid not null references public.clubs(id) on delete cascade,
  section      text not null,
  source       text not null,
  scope        text not null,
  status       text not null default 'running',
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  teams_ok     integer,
  teams_failed integer,
  read_count   integer,
  created      integer,
  updated      integer,
  unchanged    integer,
  omitted      integer,
  error        text,
  triggered_by uuid references public.profiles(id) on delete set null,
  constraint ffcv_sync_runs_section_valid check (
    section in ('partidos', 'resultados', 'clasificaciones', 'horarios', 'campos', 'sanciones')
  ),
  constraint ffcv_sync_runs_source_valid check (source in ('web_club', 'api_ffcv')),
  constraint ffcv_sync_runs_scope_valid check (scope in ('temporada', 'pendientes')),
  constraint ffcv_sync_runs_status_valid check (status in ('running', 'ok', 'partial', 'failed')),
  constraint ffcv_sync_runs_finished_iff_done check (
    (status = 'running') = (finished_at is null)
  ),
  constraint ffcv_sync_runs_counts_non_negative check (
    coalesce(teams_ok, 0) >= 0 and coalesce(teams_failed, 0) >= 0
    and coalesce(read_count, 0) >= 0 and coalesce(created, 0) >= 0
    and coalesce(updated, 0) >= 0 and coalesce(unchanged, 0) >= 0
    and coalesce(omitted, 0) >= 0
  )
);

comment on table public.ffcv_sync_runs is
  'Una fila por descarga de una seccion de la FFCV para un club: con que fuente, que '
  'alcance (temporada entera o lo pendiente), como acabo y sus recuentos. La pantalla '
  'FFCV de /platform pinta la ultima de cada seccion. Solo superadmin.';
comment on column public.ffcv_sync_runs.scope is
  'temporada = la carga completa (boton manual); pendientes = la jornada siguiente mas '
  'las pasadas con un partido nuestro sin jugar (aplazados).';
comment on column public.ffcv_sync_runs.triggered_by is
  'Quien pulso el boton. NULL queda para una descarga sin persona (un cron, cuando lo haya).';

create index ffcv_sync_runs_club_section_started_idx
  on public.ffcv_sync_runs (club_id, section, started_at desc);

alter table public.ffcv_club_sources enable row level security;
alter table public.ffcv_sync_runs    enable row level security;

create policy ffcv_club_sources_select_superadmin on public.ffcv_club_sources
  for select to authenticated using (public.is_superadmin());
create policy ffcv_club_sources_insert_superadmin on public.ffcv_club_sources
  for insert to authenticated with check (public.is_superadmin());
create policy ffcv_club_sources_update_superadmin on public.ffcv_club_sources
  for update to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

create policy ffcv_sync_runs_select_superadmin on public.ffcv_sync_runs
  for select to authenticated using (public.is_superadmin());
create policy ffcv_sync_runs_insert_superadmin on public.ffcv_sync_runs
  for insert to authenticated with check (public.is_superadmin());
create policy ffcv_sync_runs_update_superadmin on public.ffcv_sync_runs
  for update to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- Sin nada para anon: ni grant ni policy.
revoke all on public.ffcv_club_sources from anon;
revoke all on public.ffcv_sync_runs    from anon;
