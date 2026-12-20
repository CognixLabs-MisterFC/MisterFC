-- Competición (PR 3 del bloque) — reserva el slug `competicion`.
--
-- CONTEXTO: la web estrena la ruta `/{idioma}/competicion` (índice de Competición). Un club
-- con slug `competicion` quedaría tapado: su login en `misterfc.es/competicion` serviría la
-- ruta. El censo `slugs-reservados-censo.test.ts` se puso rojo al crear la carpeta.
--
-- Recrea `is_reserved_slug` con la lista de 20261133000000 COPIADA tal cual (ninguna
-- migración posterior la redefine) más `competicion`. Solo blinda clubes FUTUROS
-- (`platform_create_club`, `platform_propose_slug` y el trigger `clubs_slug_no_reservado`).
--
-- Y comprueba al aplicar que NINGÚN club existente tiene ya ese slug: si lo tuviera, la
-- ruta nueva le taparía el login, y eso no lo arregla reservar. Entonces la migración se
-- para y lo dice, para decidir antes de publicar la ruta.

create or replace function public.is_reserved_slug(p_slug text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select lower(btrim(coalesce(p_slug, ''))) = any (array[
    -- Rutas estáticas directas bajo [locale]
    'check-email','clubes','dev-diagram','dev-pitch-editor','forgot-password',
    'invite','onboarding','platform','re-consentimiento','reset-password',
    'signin','spectator',
    'aplicacion','cuenta-eliminada','suscripcion',
    -- Rutas del grupo (authenticated) (transparente → /{locale}/{ruta})
    'ajustes','anuncios','asistencia','calendario','convocatorias','cuerpo-tecnico',
    'dashboard','directos','ejercicios','entrenamientos','equipos','estadisticas-equipo',
    'formaciones','invitations','jugadas','jugadores','mensajes','mi-equipo','mi-ficha',
    'mi-informe','mis-equipos','novedades','partidos','perfil','pizarra','plantilla',
    'sesiones','supresiones',
    'miembros','patrocinadores',
    'informes',
    'competicion',
    -- Redirects de next.config.ts y exclusiones del matcher del middleware
    'abrir-invitacion','categorias','monitoring',
    -- Web comercial: grupo (web)
    'funciones','seguridad','demo','portada',
    -- Web comercial: reservas defensivas
    'precios','contacto','soporte','ayuda','blog','empresa','clientes',
    -- Reservas defensivas (infra, auth, futuro, ficheros de raíz)
    'api','auth','admin','app','www','signup','login','logout','settings','account',
    'help','about','legal','privacy','terms','c','assets','static','public','_next',
    'favicon.ico','robots.txt','sitemap.xml'
  ]);
$$;

revoke all on function public.is_reserved_slug(text) from public;
grant execute on function public.is_reserved_slug(text) to authenticated, service_role;

-- Comprobación al aplicar. Imprime lo que mide también cuando pasa.
do $$
declare
  v_clubes int;
begin
  select count(*) into v_clubes from public.clubs where lower(btrim(slug)) = 'competicion';
  raise notice 'clubes con slug competicion: %', v_clubes;
  if v_clubes > 0 then
    raise exception 'hay % club(es) con slug "competicion": la ruta /competicion les taparía el login', v_clubes;
  end if;
  if not public.is_reserved_slug('competicion') then
    raise exception 'competicion no ha quedado reservado';
  end if;
  if not (public.is_reserved_slug('calendario') and public.is_reserved_slug('demo')
          and public.is_reserved_slug('miembros') and public.is_reserved_slug('informes')) then
    raise exception 'se ha perdido la lista anterior';
  end if;
  if public.is_reserved_slug('udfonteta') or public.is_reserved_slug('club-beta-test') then
    raise exception 'un slug de club existente ha quedado reservado';
  end if;
end;
$$;
