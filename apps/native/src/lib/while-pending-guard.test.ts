import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Punto 10 — guard de la CLASE «el botón se suelta antes de que se vea el resultado».
 *
 * El defecto: tras una escritura, la pantalla apagaba su «ocupado» y lanzaba
 * `refresh();` sin esperarlo. El botón volvía a estar activo con el estado VIEJO
 * durante la relectura (1-2 s): parecía que no se había pulsado.
 *
 * Criterio: un `refresh();` SUELTO (sin `await`, `void` ni `return`) en la misma
 * función que un setter de ocupado (`set…Busy…(` / `set…Saving…(`). La forma buena es
 * `whilePending(setBusy, async () => { …; await refresh(); })`.
 *
 * Qué NO cubre: un ocupado con otro nombre (`setLoading`, `setSending`…), una
 * relectura con otro nombre (`reload()`), o la función de ocupado a más de
 * `BACK` líneas del `refresh();`. Los `refresh();` sueltos sin ocupado en su función
 * (enviar un mensaje, cerrar un modal) no son de esta clase y no se cuentan.
 */

const BARE_REFRESH = /^\s*(?:if \(.*\)\s*)?(?:else\s*)?refresh\(\);/;
const BUSY_SETTER = /\bset\w*(?:Busy|Saving)\w*\(/;
const FUNCTION_START = /useCallback\(|async function|async \(|^\s*function /;
const BACK = 40;
const FORWARD = 12;

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/\/\/.*$/gm, '');
}

/** Líneas (1-based) con un `refresh();` suelto en una función que maneja un ocupado. */
export function busyRefreshViolations(source: string): number[] {
  const lines = stripComments(source).split('\n');
  const out: number[] = [];
  lines.forEach((line, i) => {
    if (!BARE_REFRESH.test(line)) return;
    let start = i;
    for (let k = i - 1; k >= Math.max(0, i - BACK); k--) {
      start = k;
      if (FUNCTION_START.test(lines[k] ?? '')) break;
    }
    let end = i;
    for (let k = i + 1; k <= Math.min(lines.length - 1, i + FORWARD); k++) {
      if (FUNCTION_START.test(lines[k] ?? '')) break;
      end = k;
    }
    const region = lines.slice(start, end + 1).join('\n');
    if (BUSY_SETTER.test(region)) out.push(i + 1);
  });
  return out;
}

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return tsxFiles(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

const SRC = join(__dirname, '..');

describe('guard · el ocupado no se suelta antes de la relectura (punto 10)', () => {
  it('caza las dos formas que había en main (control positivo)', () => {
    // Forma 1 (directo, convocatoria, post-partido…): se apaga y después se relee.
    const apagaAntes = [
      'const run = useCallback(async () => {',
      '  setBusy(true);',
      '  const r = await write();',
      '  setBusy(false);',
      '  if (r.ok) {',
      '    refresh();',
      '  }',
      '}, []);',
    ].join('\n');
    // Forma 2 (supresiones): el `finally` lo apaga con la relectura aún en vuelo.
    const finallyAntes = [
      'const post = async (path: string) => {',
      '  setBusy(true);',
      '  try {',
      '    const r = await write(path);',
      '    if (r.ok) refresh();',
      '  } finally {',
      '    setBusy(false);',
      '  }',
      '};',
    ].join('\n');
    expect(busyRefreshViolations(apagaAntes)).toEqual([6]);
    expect(busyRefreshViolations(finallyAntes)).toEqual([5]);
  });

  it('no cuenta lo bueno: relectura esperada, o refresh suelto sin ocupado', () => {
    const esperada = [
      'const run = useCallback(async () => {',
      '  await whilePending(setBusy, async () => {',
      '    await refresh();',
      '  });',
      '}, []);',
    ].join('\n');
    const sinOcupado = [
      'onPublished={() => {',
      '  setSheetOpen(false);',
      '  refresh();',
      '}}',
    ].join('\n');
    expect(busyRefreshViolations(esperada)).toEqual([]);
    expect(busyRefreshViolations(sinOcupado)).toEqual([]);
  });

  it('ningún fichero de la app suelta el ocupado antes de la relectura', () => {
    const files = tsxFiles(SRC);
    // Denominador: si la búsqueda no encuentra las pantallas, el 0 de abajo no dice nada.
    expect(files.some((f) => f.endsWith(join('screens', 'staff', 'directo.tsx')))).toBe(true);
    const found = files.flatMap((f) =>
      busyRefreshViolations(readFileSync(f, 'utf8')).map((l) => `${relative(SRC, f)}:${l}`),
    );
    expect(found).toEqual([]);
  });
});
