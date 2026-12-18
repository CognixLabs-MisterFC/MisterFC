import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guard del punto 9 (18-12-2026): marcar un hilo como leído en un `useEffect` al
 * MONTAR deja el círculo de «no leído» encendido, porque las pantallas de hilo son
 * rutas de pestaña ocultas que no se desmontan. Toda pantalla que llame a una
 * `mark…ConversationReadFromClient` lo hace a través de `useMarkReadWhileOpen`.
 *
 * Mira la LLAMADA (con paréntesis), no el nombre suelto: un comentario que lo cite no
 * cuenta.
 */
const SRC = join(process.cwd(), 'src');
const CALL = /\bmark\w*ConversationReadFromClient\s*\(/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe('marcar hilos como leídos', () => {
  const callers = files(SRC).filter((f) => CALL.test(readFileSync(f, 'utf8')));

  it('las tres pantallas de hilo marcan leído (el censo no está vacío)', () => {
    expect(callers.map((f) => relative(SRC, f)).sort()).toEqual([
      'screens/family/mensaje-detalle.tsx',
      'screens/family/mensaje-equipo.tsx',
      'screens/staff/mensaje-staff.tsx',
    ]);
  });

  it('todas lo hacen con useMarkReadWhileOpen, no en un efecto al montar', () => {
    const sueltas = callers.filter((f) => !/useMarkReadWhileOpen\(/.test(readFileSync(f, 'utf8')));
    expect(sueltas.map((f) => relative(SRC, f))).toEqual([]);
  });
});
