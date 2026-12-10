import { redirect } from 'next/navigation';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Mail, Users } from 'lucide-react';
import {
  ADMIN_ROLES,
  TEAM_STAFF_ROLES,
  assignmentTargetTeamIds,
  staffAssignmentPermission,
  type TeamStaffRole,
} from '@misterfc/core';
import { loadShellContext } from '@/lib/auth-shell';
import { Link } from '@/i18n/navigation';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { StaffSearchInput } from './_components/staff-search-input';
import { StaffFilters } from './_components/staff-filters';
import { MoveStaffDialog } from './_components/move-staff-dialog';
import { AddAssignmentDialog } from './_components/add-assignment-dialog';
import { ExportCsvButton } from './_components/export-csv-button';
import { loadCoachList } from './queries';
import type { Role } from '../jugadores/queries';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    role?: string | string[];
    team?: string | string[];
    category?: string | string[];
  }>;
};

// E-7b — Vista DIRECCIÓN: admin/director/coordinador (= DIRECCION/ADMIN_ROLES). El
// entrenador_principal salió de aquí (antes MANAGER_ROLES) → usa la vista ligera
// /mi-equipo/cuerpo-tecnico. Consistente con la entrada de nav. La ficha
// [membershipId] no se toca (su guard sigue como estaba).
const ALLOWED_VIEW_ROLES = ADMIN_ROLES;

function normalizeMulti(v: string | string[] | undefined): string[] {
  if (v == null) return [];
  const arr = Array.isArray(v) ? v : [v];
  return arr.filter((s) => s.length > 0);
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.charAt(0).toUpperCase() ?? '';
  const last = parts[parts.length - 1]?.charAt(0).toUpperCase() ?? '';
  return `${first}${last !== first ? last : ''}`.slice(0, 2);
}

export default async function CuerpoTecnicoPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;

  const ctx = await loadShellContext();
  if (!ctx) redirect(`/${locale}/signin`);

  const role = ctx.activeClub.role as Role;
  if (!ALLOWED_VIEW_ROLES.includes(role)) {
    redirect(`/${locale}`);
  }

  const t = await getTranslations('cuerpo_tecnico');
  const tStaff = await getTranslations('staff.role');
  const tClubRole = await getTranslations('roles');

  const search = (sp.q ?? '').trim();
  const staffRolesRaw = normalizeMulti(sp.role);
  const staffRoles = staffRolesRaw.filter((r) =>
    (TEAM_STAFF_ROLES as readonly string[]).includes(r)
  ) as TeamStaffRole[];
  const teamIds = normalizeMulti(sp.team);
  const categoryIds = normalizeMulti(sp.category);

  const result = await loadCoachList(ctx.activeClub.club.id, role, {
    search,
    staffRoles,
    teamIds,
    categoryIds,
  });

  // Columna de email de entrada: solo si este rol la ve y la lectura fue bien.
  const showLoginEmail = result.loginEmails === 'ok';

  const hasFilters =
    search.length > 0 ||
    staffRoles.length > 0 ||
    teamIds.length > 0 ||
    categoryIds.length > 0;

  // E-final-2 — Mover staff acotado para el coordinador (igual que en la ficha):
  // destino y botón solo para equipos que coordina; rol sin 'coordinador'.
  const coordinatedTeamIds = result.coordinatedTeamIds;
  const moveTargetTeams = coordinatedTeamIds
    ? result.visibleTeams.filter((t) => coordinatedTeamIds.includes(t.id))
    : result.visibleTeams;
  const targetsForMove = moveTargetTeams.map((t) => ({
    id: t.id,
    name: t.name,
    category_name: t.category_name,
  }));
  // Funciones ofrecidas al MOVER. El coordinador no nombra coordinadores (la RLS
  // C-1d ya lo bloquea); admin/director, lista completa.
  const assignableRoles =
    role === 'coordinador'
      ? TEAM_STAFF_ROLES.filter((r) => r !== 'coordinador')
      : TEAM_STAFF_ROLES;

  // W-2b — AGREGAR ROL. Lo que se ofrece sale de core, no de aquí.
  //
  // Antes esta pantalla le pasaba al diálogo `result.visibleTeams` enteros, con un
  // comentario que decía que acotar a los coordinados era «una regla del movimiento,
  // no de la asignación». Era falso: `team_staff_insert_admin` aplica
  // `user_coordinates_team` AL PROPIO INSERT. Resultado medido en W-2: a un
  // coordinador que además fuera ayudante en otro equipo se le ofrecía ese equipo y
  // el INSERT le respondía 42501 → «No tienes permiso para asignar staff».
  const permisoAsignar = staffAssignmentPermission(role);
  const idsAsignables = new Set(
    assignmentTargetTeamIds(
      role,
      result.visibleTeams.map((tm) => tm.id),
      coordinatedTeamIds,
    ),
  );
  const teamsParaAgregarRol = result.visibleTeams.filter((tm) => idsAsignables.has(tm.id));

  // E-7b — CSV de dirección. Filas construidas server-side desde el conjunto YA
  // visible/filtrado (result.coaches respeta scope de rol + filtros activos). Las
  // asignaciones múltiples se concatenan por '; ' en las 3 columnas paralelas
  // (equipos / rol de staff / categoría), en el mismo orden.
  const csvHeaders = [
    t('csv.col.name'),
    t('csv.col.club_role'),
    t('csv.col.teams'),
    t('csv.col.staff_role'),
    t('csv.col.category'),
    t('csv.col.phone'),
    t('csv.col.email'),
  ];
  const csvRows = result.coaches.map((c) => [
    c.full_name,
    tClubRole(c.club_role),
    c.assignments.map((a) => a.team_name).join('; '),
    c.assignments.map((a) => tStaff(a.staff_role)).join('; '),
    c.assignments.map((a) => a.category_name).join('; '),
    c.phone ?? '',
    c.contact_email ?? '',
  ]);
  const csvFilename = `cuerpo-tecnico-${new Date().toISOString().slice(0, 10)}.csv`;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('count', { count: result.total })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* BUG 3 · A-3 — invitar se pide AQUÍ, no desde un equipo. El orden es
              primero entrar en el club y luego recibir equipos: quien ya está
              dentro no se invita, se le añade (ver "Agregar rol" en cada fila).
              La pantalla de invitaciones es solo dirección (C-2b), así que al
              coordinador no se le ofrece un botón que le acabaría echando. */}
          {(role === 'admin_club' || role === 'director') && (
            <Button asChild variant="outline" size="sm" className="gap-2">
              <Link href="/invitations">
                <Mail className="size-4" aria-hidden />
                <span>{t('invite.action')}</span>
              </Link>
            </Button>
          )}
          <ExportCsvButton
            filename={csvFilename}
            headers={csvHeaders}
            rows={csvRows}
            label={t('csv.export')}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <StaffSearchInput />
        <StaffFilters
          teams={result.visibleTeams.map((tm) => ({
            id: tm.id,
            name: tm.name,
            category_name: tm.category_name,
          }))}
          categories={result.visibleCategories.map((c) => ({
            id: c.id,
            name: c.name,
          }))}
          activeStaffRoles={staffRoles}
          activeTeamIds={teamIds}
          activeCategoryIds={categoryIds}
        />
      </div>

      {/* 10-12-2026 — email de entrada (solo dirección). Si la lectura falla se dice,
          en vez de pintar una columna vacía que se leería «nadie tiene email». */}
      {result.loginEmails === 'error' && (
        <p role="alert" className="text-sm text-destructive">
          {t('login_email.error')}
        </p>
      )}

      {result.coaches.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Users
              className="size-10 text-muted-foreground"
              aria-hidden
            />
            <p className="text-sm text-muted-foreground">
              {hasFilters ? t('empty_filtered') : t('empty')}
            </p>
            {hasFilters && (
              <Button asChild variant="outline" size="sm">
                <Link href="/cuerpo-tecnico">{t('filters.clear')}</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="sr-only">
            <CardTitle>{t('title')}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12" aria-label={t('table.avatar')} />
                  <TableHead>{t('table.name')}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {t('table.club_role')}
                  </TableHead>
                  {showLoginEmail && (
                    <TableHead className="hidden md:table-cell">
                      {t('table.login_email')}
                    </TableHead>
                  )}
                  <TableHead>{t('table.teams')}</TableHead>
                  <TableHead className="text-right">
                    {t('table.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.coaches.map((c) => (
                  <TableRow key={c.membership_id}>
                    <TableCell>
                      <span
                        className="inline-flex size-8 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
                        aria-hidden
                      >
                        {initials(c.full_name)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/cuerpo-tecnico/${c.membership_id}`}
                        className="flex flex-col hover:underline"
                      >
                        <span className="font-medium">{c.full_name}</span>
                        <span className="text-xs text-muted-foreground md:hidden">
                          {tClubRole(c.club_role)}
                        </span>
                      </Link>
                      {showLoginEmail && c.login_email && (
                        <a
                          href={`mailto:${c.login_email}`}
                          className="break-all text-xs text-muted-foreground hover:underline md:hidden"
                        >
                          {c.login_email}
                        </a>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className="text-sm text-muted-foreground">
                        {tClubRole(c.club_role)}
                      </span>
                    </TableCell>
                    {showLoginEmail && (
                      <TableCell className="hidden md:table-cell">
                        {c.login_email ? (
                          <a
                            href={`mailto:${c.login_email}`}
                            className="break-all text-sm hover:underline"
                          >
                            {c.login_email}
                          </a>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    )}
                    <TableCell>
                      {c.assignments.length === 0 ? (
                        <span className="text-sm text-muted-foreground">
                          {t('table.no_teams')}
                        </span>
                      ) : (
                        <ul className="flex flex-wrap gap-1">
                          {c.assignments.map((a) => (
                            <li key={a.team_staff_id}>
                              <Link
                                href={`/equipos/${a.team_id}`}
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-card/30 px-2 py-0.5 text-xs hover:bg-card/60"
                                style={{
                                  borderLeftWidth: 3,
                                  borderLeftColor: a.team_color,
                                }}
                                title={`${a.category_name} · ${tStaff(a.staff_role)}`}
                              >
                                <span className="font-medium">{a.team_name}</span>
                                <span className="text-muted-foreground">
                                  · {tStaff(a.staff_role)}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {/* Agregar rol: el MISMO diálogo de la ficha. Aparece
                            aunque la persona no tenga ninguna asignación — que es
                            justo el caso que hay que poder resolver desde aquí.
                            Equipos y funciones: los que acepta la RLS, resueltos en
                            core (W-2b). */}
                        {permisoAsignar.canAssign && (
                          <AddAssignmentDialog
                            membershipId={c.membership_id}
                            teams={teamsParaAgregarRol.map((tm) => ({
                              id: tm.id,
                              name: tm.name,
                              category_name: tm.category_name,
                            }))}
                            assignableRoles={permisoAsignar.roles}
                          />
                        )}
                        {result.canManage &&
                          c.assignments[0] &&
                          (coordinatedTeamIds === null ||
                            coordinatedTeamIds.includes(
                              c.assignments[0].team_id
                            )) && (
                            <MoveStaffDialog
                              compact
                              membershipId={c.membership_id}
                              teamStaffId={c.assignments[0].team_staff_id}
                              currentTeamId={c.assignments[0].team_id}
                              currentStaffRole={c.assignments[0].staff_role}
                              assignableRoles={assignableRoles}
                              targets={targetsForMove}
                            />
                          )}
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/cuerpo-tecnico/${c.membership_id}`}>
                            {t('row_actions.open')}
                          </Link>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
