import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Punto 1 (ronda de pruebas), decisión de Jose del 18-12-2026: «Empieza por un evento
 * suelto de un equipo, sin repetición.» La app crea por `/api/events/create`; la web,
 * por la server action `createEvent`. Este guard vigila, sobre el CÓDIGO FUENTE de la
 * web (sin comentarios: uno que nombre la función no hace pasar el aserto):
 *
 *  · el endpoint exige usuario (bearer → 401) y escribe con el cliente del USUARIO
 *    (la RLS es el gate), nunca con service-role;
 *  · el alta de la app pasa por el recorte de core y por la MISMA regla del festivo
 *    que la web: la regla vive en `lib/events-create.ts` y la server action ya no
 *    tiene una copia propia.
 */

const RAIZ = join(__dirname, '..', '..', '..', '..', '..');
const sinComentarios = (src: string) => src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const leer = (ruta: string) => sinComentarios(readFileSync(join(RAIZ, ruta), 'utf8'));

const ROUTE = 'apps/web/src/app/api/events/create/route.ts';
const LIB = 'apps/web/src/lib/events-create.ts';
const ACTIONS = 'apps/web/src/app/[locale]/(authenticated)/calendario/actions.ts';

describe('crear evento desde la app (/api/events/create)', () => {
  it('sin usuario responde 401 y escribe con el cliente del usuario', () => {
    const src = leer(ROUTE);
    expect(src).toMatch(/const auth = await resolveUserFromRequest\(req\);/);
    expect(src).toMatch(
      /if \(!auth\) return NextResponse\.json\(\{ error: 'unauthorized' \}, \{ status: 401 \}\);/,
    );
    expect(src).toMatch(/createSingleTeamEventWeb\(auth\.supabase, auth\.user\.id, raw\)/);
    expect(src).not.toMatch(/service|admin/i);
    expect(leer(LIB)).not.toMatch(/createSupabaseAdminClient|SERVICE_ROLE/);
  });

  it('el permiso denegado por la RLS sale como 403', () => {
    expect(leer(LIB)).toMatch(
      /error\?\.code === '42501'\) return \{ success: false, error: 'forbidden' \}/,
    );
    expect(leer(ROUTE)).toMatch(/res\.error === 'forbidden'\s*\?\s*403/);
  });

  it('el alta de la app pasa por el recorte de core y por la regla del festivo', () => {
    const src = leer(LIB);
    const fn = src.slice(src.indexOf('export async function createSingleTeamEventWeb'));
    expect(fn).toMatch(/parseSingleTeamEventInput\(raw\)/);
    expect(fn).toMatch(/await resolveSingleTrainingApproval\(/);
    expect(fn).toMatch(/if \(pendingApproval\) \{\s*await notifyApprovalRequested\(/);
    expect(fn).toMatch(/\.\.\.approvalCols,/);
    expect(fn).toMatch(/recurrence_rule: null,/);
  });

  it('la server action usa la MISMA regla del festivo, sin copia propia', () => {
    const src = leer(ACTIONS);
    expect(src).toMatch(/from '@\/lib\/events-create'/);
    expect(src).toMatch(/await resolveSingleTrainingApproval\(/);
    expect(src).toMatch(/await notifyApprovalRequested\(/);
    expect(src).not.toMatch(/user_is_admin_or_director/);
    expect(src).not.toMatch(/function notifyApprovalRequested/);
    expect(src).not.toMatch(/function madridDateKey/);
  });
});
