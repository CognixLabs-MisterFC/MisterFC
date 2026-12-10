import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CENSO del email de entrada en Cuerpo técnico (web).
 *
 * QUÉ SE PROTEGE. Decisión de Jose, 10-12-2026: «el email de entrada, con la
 * función nueva que solo se lo da a la dirección de ese club. Y que se vea en el
 * listado de Cuerpo técnico, no solo en la ficha.»
 *
 *  1. Las DOS cargas (listado y ficha) piden los emails (`attachLoginEmails`).
 *  2. El LISTADO pinta `c.login_email` en su columna, y solo con la lectura en `ok`.
 *  3. La FICHA pinta `coach.login_email`, y solo con la lectura en `ok`.
 *  4. Las dos pantallas avisan si la lectura falló, en vez de pintarlo como vacío.
 *
 * QUIÉN lo ve lo fija la base (pgTAP `club_staff_login_emails.sql`) y core
 * (`login-email.test.ts`); esto mide el CABLEADO, que no se puede medir de otra
 * forma: `apps/web` no tiene runner de tests.
 */
function repoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    if (existsSync(join(dir, 'apps/web/vercel.json'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`no encuentro la raíz del repo subiendo desde ${process.cwd()}`);
}

const DIR = 'apps/web/src/app/[locale]/(authenticated)/cuerpo-tecnico';

/** Sin comentarios: que un comentario que cite el campo no cuente como uso. */
function codigo(ruta: string): string {
  return readFileSync(join(repoRoot(), ruta), 'utf8')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

const QUERIES = codigo(`${DIR}/queries.ts`);
const LISTADO = codigo(`${DIR}/page.tsx`);
const FICHA = codigo(`${DIR}/[membershipId]/page.tsx`);

/** El trozo de una función exportada, hasta la siguiente `export`. */
function cuerpo(src: string, firma: string): string {
  const i = src.indexOf(firma);
  if (i < 0) return '';
  const j = src.indexOf('\nexport ', i + firma.length);
  return src.slice(i, j < 0 ? undefined : j);
}

describe('Cuerpo técnico · email de entrada (dirección)', () => {
  it('1 · el listado y la ficha piden los emails de entrada', () => {
    const lista = cuerpo(QUERIES, 'export async function loadCoachList(');
    const ficha = cuerpo(QUERIES, 'export async function loadCoachDetail(');
    // Control positivo: los cortes encuentran las dos funciones.
    expect(lista.length).toBeGreaterThan(100);
    expect(ficha.length).toBeGreaterThan(100);
    expect(lista).toMatch(/attachLoginEmails\(supabase, clubId, role, coaches\)/);
    expect(ficha).toMatch(/attachLoginEmails\(supabase, clubId, role, \[coach\]\)/);
    expect(QUERIES).toContain('getStaffLoginEmailsFromClient(');
  });

  it('2 · el LISTADO tiene columna de email y solo con la lectura en ok', () => {
    expect(LISTADO).toContain("result.loginEmails === 'ok'");
    expect(LISTADO).toContain("t('table.login_email')");
    // La CELDA de la columna (no la línea de móvil bajo el nombre, ni el `mailto:`):
    // un enlace cuyo TEXTO es el email.
    expect(LISTADO).toMatch(
      /<TableCell className="hidden md:table-cell">\s*\{c\.login_email \? \(\s*<a[^>]*>\s*\{c\.login_email\}\s*<\/a>/,
    );
  });

  it('3 · la FICHA pinta el email de entrada solo con la lectura en ok', () => {
    expect(FICHA).toContain("loginEmails === 'ok' && coach.login_email != null");
    // El TEXTO del enlace, no el `mailto:${coach.login_email}` del href.
    expect(FICHA).toMatch(/>\s*\{coach\.login_email\}\s*<\/a>/);
    expect(FICHA).toContain("t('contact.login_email')");
  });

  it('4 · las dos pantallas avisan si la lectura falló', () => {
    expect(LISTADO).toContain("result.loginEmails === 'error'");
    expect(FICHA).toContain("loginEmails === 'error'");
    expect(LISTADO).toContain("t('login_email.error')");
    expect(FICHA).toContain("t('login_email.error')");
  });
});
