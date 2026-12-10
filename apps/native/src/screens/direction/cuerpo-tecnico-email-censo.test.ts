import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * CENSO del email de entrada en la app de dirección (decisión de Jose, 10-12-2026:
 * listado y ficha de Cuerpo técnico, como en la web).
 *
 * Se lee el fichero en vez de renderizarlo: los tests de la nativa corren en Node,
 * sin react-native. Sin comentarios, para que citar un nombre no cuente como uso.
 */
function codigo(fichero: string): string {
  return readFileSync(join(__dirname, fichero), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

const LISTADO = codigo('cuerpo-tecnico.tsx');
const FICHA = codigo('coach-ficha.tsx');
const HOOK = codigo('use-staff-login-emails.ts');

describe('email de entrada · nativa', () => {
  it('las dos pantallas lo piden con el hook, para el club y rol activos', () => {
    for (const src of [LISTADO, FICHA]) {
      expect(src).toContain('const loginEmails = useStaffLoginEmails(clubId, activeClub?.role);');
      // La RPC solo se llama desde el hook: una pantalla que la llame por su
      // cuenta se saltaría la decisión de la caché.
      expect(src).not.toContain('getStaffLoginEmailsFromClient');
    }
  });

  it('listado: cada fila pinta el email de SU membresía', () => {
    expect(LISTADO).toMatch(
      /\{loginEmails\?\.kind === 'ok' \? \(\s*<Text[^>]*>\s*\{loginEmails\.byMembership\.get\(c\.membershipId\) \?\? '—'\}\s*<\/Text>/,
    );
  });

  it('ficha: pinta el email de la persona, con su título', () => {
    expect(FICHA).toContain('loginEmails.byMembership.get(coach.membershipId)');
    expect(FICHA).toMatch(/>\{emailDeEntrada\}<\/Text>/);
    expect(FICHA).toContain("t('cuerpo_tecnico.contact.login_email')");
  });

  it('las dos avisan si la lectura falla, en vez de dejar la fila sin email', () => {
    for (const src of [LISTADO, FICHA]) {
      expect(src).toMatch(
        /\{loginEmails\?\.kind === 'error' \? \(\s*<Text accessibilityRole="alert"[^>]*>\s*\{t\('cuerpo_tecnico\.login_email\.error'\)\}/,
      );
    }
  });

  it('el hook no guarda los emails en la caché del dispositivo', () => {
    // Control positivo: el hook es el que lee.
    expect(HOOK).toContain('getStaffLoginEmailsFromClient(supabase, clubId, role, informar)');
    expect(HOOK).not.toMatch(/useCached|fetchCached|secureCacheBacking/);
  });
});
