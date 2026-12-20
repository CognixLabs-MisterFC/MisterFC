import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../supabase/types';

/**
 * Un Supabase en memoria que APLICA los filtros que se le piden (`eq`, `in`, `or` con
 * `col.in.(…)`, `order`, `range`, `maybeSingle`). Así un test que olvida un filtro en la
 * consulta lo ve en el resultado, no solo en un registro de llamadas. Además apunta cada
 * consulta para poder afirmar sobre ella. Y devuelve SOLO las columnas del `select`, como
 * PostgREST: una columna que la consulta no pide no llega, aunque esté en la fila del test.
 */
type Fila = Record<string, unknown>;

export type Consulta = {
  tabla: string;
  filtros: string[];
  rango: [number, number] | null;
};

export function dobleSupabase(opciones: {
  tablas: Record<string, Fila[]>;
  errores?: Record<string, string>;
}): { db: SupabaseClient<Database>; consultas: Consulta[] } {
  const consultas: Consulta[] = [];

  const from = (tabla: string) => {
    const consulta: Consulta = { tabla, filtros: [], rango: null };
    consultas.push(consulta);
    const condiciones: ((f: Fila) => boolean)[] = [];
    const orden: string[] = [];
    let unica = false;
    let columnas: string[] | null = null;
    const proyectar = (f: Fila): Fila =>
      columnas === null
        ? f
        : Object.fromEntries(columnas.filter((c) => c in f).map((c) => [c, f[c]]));

    const resolver = () => {
      const error = opciones.errores?.[tabla];
      if (error) return { data: null, error: { message: error } };
      let filas = (opciones.tablas[tabla] ?? []).filter((f) => condiciones.every((c) => c(f)));
      filas = [...filas].sort((a, b) => {
        for (const col of orden) {
          const x = String(a[col] ?? '');
          const y = String(b[col] ?? '');
          if (typeof a[col] === 'number' && typeof b[col] === 'number') {
            if (a[col] !== b[col]) return (a[col] as number) - (b[col] as number);
          } else if (x !== y) return x < y ? -1 : 1;
        }
        return 0;
      });
      if (consulta.rango) filas = filas.slice(consulta.rango[0], consulta.rango[1] + 1);
      if (unica) {
        if (filas.length > 1) return { data: null, error: { message: 'más de una fila' } };
        const f = filas[0];
        return { data: f === undefined ? null : proyectar(f), error: null };
      }
      return { data: filas.map(proyectar), error: null };
    };

    const q = {
      select: (cols?: string) => {
        columnas =
          cols === undefined || cols.trim() === '*' ? null : cols.split(',').map((c) => c.trim());
        return q;
      },
      eq: (col: string, v: unknown) => {
        consulta.filtros.push(`${col}=${String(v)}`);
        condiciones.push((f) => f[col] === v);
        return q;
      },
      in: (col: string, vs: unknown[]) => {
        consulta.filtros.push(`${col} in ${vs.join(',')}`);
        condiciones.push((f) => vs.includes(f[col]));
        return q;
      },
      or: (expr: string) => {
        consulta.filtros.push(`or ${expr}`);
        const partes = [...expr.matchAll(/(\w+)\.in\.\(([^)]*)\)/g)].map((m) => ({
          col: m[1] as string,
          vs: (m[2] as string).split(','),
        }));
        if (partes.length === 0) throw new Error(`el doble no entiende el or: ${expr}`);
        condiciones.push((f) => partes.some((p) => p.vs.includes(String(f[p.col]))));
        return q;
      },
      order: (col: string) => {
        orden.push(col);
        return q;
      },
      range: (desde: number, hasta: number) => {
        consulta.rango = [desde, hasta];
        return q;
      },
      maybeSingle: () => {
        unica = true;
        return Promise.resolve(resolver());
      },
      then: <R>(ok: (v: ReturnType<typeof resolver>) => R) => Promise.resolve(resolver()).then(ok),
    };
    return q;
  };

  return { db: { from } as unknown as SupabaseClient<Database>, consultas };
}
