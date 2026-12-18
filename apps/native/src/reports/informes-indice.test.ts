import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { menuForArea } from '@/nav/config';
import { reportsIndexEntries, teamGridHref, type ReportsArea } from './informes-indice';

const AREAS: ReportsArea[] = ['staff', 'direction'];

/** Fichero de ruta de expo-router para un pathname absoluto ('/staff/x' → app/staff/x.tsx). */
function routeFileExists(pathname: string): boolean {
  return existsSync(join(process.cwd(), 'app', `${pathname}.tsx`));
}

describe('índice Informes de la app', () => {
  it.each(AREAS)('«%s»: con equipos, asistencia y minutos y, al final, desarrollo', (area) => {
    expect(reportsIndexEntries(area, 3).map((e) => e.key)).toEqual([
      'asistencia',
      'minutos',
      'desarrollo',
    ]);
  });

  it.each(AREAS)('«%s»: sin ningún equipo que abrir, solo desarrollo', (area) => {
    expect(reportsIndexEntries(area, 0).map((e) => e.key)).toEqual(['desarrollo']);
  });

  it('desarrollo: el entrenador va a la campaña de sus equipos; la dirección, a la del club', () => {
    const dev = (area: ReportsArea) =>
      reportsIndexEntries(area, 0).find((e) => e.key === 'desarrollo')?.href.pathname;
    expect(dev('staff')).toBe('/staff/informes-desarrollo');
    expect(dev('direction')).toBe('/direction/pendientes-informes');
  });

  it.each(AREAS)('«%s»: cada destino del índice y de la lista existe como ruta', (area) => {
    const team = { id: 't1', name: 'Infantil B', season: '2026-2027' };
    const paths = [
      ...reportsIndexEntries(area, 1).map((e) => e.href.pathname),
      teamGridHref(area, team, 'minutos').pathname,
    ];
    expect(paths.length).toBe(4);
    expect(paths.filter((p) => !routeFileExists(p))).toEqual([]);
  });

  it('el equipo elegido abre SU cuadrícula del tipo elegido, en su área', () => {
    const team = { id: 't1', name: 'Infantil B', season: '2026-2027' };
    expect(teamGridHref('direction', team, 'minutos')).toEqual({
      pathname: '/direction/cuadricula',
      params: { teamId: 't1', name: 'Infantil B', color: '', kind: 'minutos' },
    });
  });

  it('la dirección tiene Informes en su menú, como el cuerpo técnico', () => {
    expect(menuForArea('direction', 'director').map((m) => m.name)).toContain('informes');
    expect(menuForArea('staff', 'entrenador_principal').map((m) => m.name)).toContain('informes');
    expect(menuForArea('staff', 'coordinador').map((m) => m.name)).toContain('informes');
  });
});
