import { describe, expect, it } from 'vitest';
import {
  filaDeEvento,
  leerEquiposDelClubFromClient,
  prepararImportacionFromClient,
  revisarPartido,
  veredictoDeEquipo,
  veredictoDeRespuesta,
} from '../importar';
import type { PartidoFfcv } from '../types';
import { ACTOR, CFG, EQUIPO, FILA_EQUIPO, apiCompleta, cliente } from './dobles-ffcv';

describe('revisarPartido · los CHECK de la tabla, antes de la base', () => {
  const p: PartidoFfcv = {
    acta: '1',
    jornada: 1,
    fechaHoraIso: '2026-10-18T08:30:00.000Z',
    enCasa: true,
    rival: 'X',
    codigoRival: '2',
    campo: 'C',
    jugado: false,
    horaDeRelleno: false,
  };

  it('acepta un partido normal', () => {
    expect(revisarPartido('Infantil B', p)).toEqual({ titulo: 'Infantil B - X' });
  });

  it('un título imposible se omite con motivo, no se manda a la base', () => {
    const r = revisarPartido('A'.repeat(150), { ...p, rival: 'B'.repeat(60) });
    expect(r).toHaveProperty('motivo');
  });

  it('una jornada fuera de rango se omite (CHECK events_ffcv_round_positive)', () => {
    expect(revisarPartido('Infantil B', { ...p, jornada: 0 })).toHaveProperty('motivo');
    expect(revisarPartido('Infantil B', { ...p, jornada: 201 })).toHaveProperty('motivo');
  });
});

describe('leerEquiposDelClubFromClient', () => {
  it('separa los importables de los que faltan por ubicar y los no vinculados', async () => {
    const { db } = cliente({
      equipos: [
        {
          id: 't1',
          name: 'Infantil B',
          club_id: 'c1',
          ffcv_team_code: '15140',
          ffcv_season_code: '22',
          ffcv_competition_code: '905431987',
          ffcv_group_code: '905432005',
        },
        {
          id: 't2',
          name: 'Alevín A',
          club_id: 'c1',
          ffcv_team_code: '15141',
          ffcv_season_code: '22',
          ffcv_competition_code: null,
          ffcv_group_code: null,
        },
        { id: 't3', name: 'Senior A', club_id: 'c1', ffcv_team_code: null },
      ],
    });
    const r = await leerEquiposDelClubFromClient(db, { clubId: 'c1', season: '2026-27' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.importables.map((e) => e.nombre)).toEqual(['Infantil B']);
    expect(r.datos.sinUbicacion.map((e) => e.nombre)).toEqual(['Alevín A']);
    expect(r.datos.sinVincular.map((e) => e.nombre)).toEqual(['Senior A']);
  });
});

describe('filaDeEvento', () => {
  it('no inventa ends_at ni notas', () => {
    const fila = filaDeEvento(
      EQUIPO,
      {
        acta: '26539172',
        jornada: 1,
        fechaHoraIso: '2026-10-18T08:30:00.000Z',
        enCasa: true,
        rival: 'R',
        codigoRival: '9',
        campo: 'C',
        jugado: false,
        horaDeRelleno: false,
      },
      'T',
      ACTOR,
      null,
    );
    expect(fila.ends_at).toBeNull();
    expect(fila.notes).toBeNull();
    expect(fila.all_day).toBe(false);
    expect(fila.type).toBe('match');
  });
});

// ════════════════════════════════════════════════════════════════════════════════════
// EL PRIMER VIAJE de una descarga por la API: los equipos y el mapa de direcciones. Los
// lotes de cada equipo están en `portal.test.ts`.
// ════════════════════════════════════════════════════════════════════════════════════

describe('prepararImportacionFromClient', () => {
  it('devuelve los equipos importables y el mapa de direcciones del catálogo', async () => {
    const { db } = cliente({ equipos: [FILA_EQUIPO] });
    const r = await prepararImportacionFromClient(
      db,
      { clubId: EQUIPO.clubId, season: '2026-27' },
      { ...CFG, fetchImpl: apiCompleta({}) },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.importables).toHaveLength(1);
    expect(r.datos.direcciones).toEqual({
      'Polideportivo Mpal. de Nazaret F-11': 'Carrer Fernando Morais de la Horra, 46024 Valencia',
    });
  });

  it('si el catálogo falla, FALLA CERRADO en vez de devolver un mapa vacío', async () => {
    // Un mapa a medias presentado como completo convierte «no se pudo leer» en «este
    // campo no tiene direccion», que es la mentira silenciosa de siempre.
    const { db } = cliente({ equipos: [FILA_EQUIPO] });
    const r = await prepararImportacionFromClient(
      db,
      { clubId: EQUIPO.clubId, season: '2026-27' },
      { ...CFG, fetchImpl: apiCompleta({ catalogo: { estado: '1' }, statusCatalogo: 200 }) },
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.detalle).toContain('catalogo de campos');
  });
});

describe('veredictoDeEquipo · un fallo con HTTP 200 no se pinta como hecho', () => {
  const FALLO = {
    motivo: 'api',
    detalle: 'el equipo 15146 no aparece en ninguna jornada',
  } as const;

  it('EL AGUJERO DEL 2026-10-13: ok:true con resumen.fallo es ROTO, no hecho', () => {
    // Alevín C y Benjamín A llegaron exactamente así: 200, ok:true, contadores a cero y
    // un fallo dentro. La pantalla los enseñó como «0 nuevos, 0 ya estaban».
    const v = veredictoDeEquipo(true, {
      ok: true,
      resumen: { fallo: FALLO, leidos: 0, creados: 0, yaEstaban: 0 },
    });
    expect(v.ok).toBe(false);
    expect(v).toEqual({ ok: false, fallo: FALLO });
  });

  it('sin fallo devuelve el resumen, ya estrechado', () => {
    const resumen = { fallo: null, leidos: 26, creados: 0, yaEstaban: 26 };
    const v = veredictoDeEquipo(true, { ok: true, resumen });
    expect(v).toEqual({ ok: true, resumen });
  });

  it('un HTTP malo va por la clave de error de la ruta', () => {
    expect(veredictoDeEquipo(false, { error: 'prohibido' })).toEqual({
      ok: false,
      clave: 'prohibido',
    });
  });

  it('ok:false, o un sobre sin resumen, caen en la clave genérica', () => {
    expect(veredictoDeEquipo(true, { ok: false })).toEqual({ ok: false, clave: 'ffcv' });
    expect(veredictoDeEquipo(true, { ok: true })).toEqual({ ok: false, clave: 'ffcv' });
    expect(veredictoDeEquipo(true, { ok: true, resumen: null })).toEqual({
      ok: false,
      clave: 'ffcv',
    });
  });
});

describe('veredictoDeRespuesta · un cuerpo que no es JSON no es un problema de red', () => {
  /**
   * El 2026-10-13, los cinco últimos equipos de la serie salieron con «No se ha podido
   * conectar». No era la red: Vercel había matado la invocación a los 300 s y devuelto
   * su página de error en HTML, y el `res.json()` del diálogo lanzaba dentro del mismo
   * `catch` que la caída de red. El mensaje acusaba a la conexión de Jose.
   */
  it('EL CASO MEDIDO: la página de timeout de Vercel es «servidor», no «red»', () => {
    const v = veredictoDeRespuesta(504, '<!DOCTYPE html><title>504: GATEWAY_TIMEOUT</title>');
    expect(v).toEqual({ ok: false, clave: 'servidor', status: 504 });
  });

  it('un 200 con cuerpo que no es JSON también, y lleva su estado', () => {
    expect(veredictoDeRespuesta(200, 'no soy json')).toEqual({
      ok: false,
      clave: 'servidor',
      status: 200,
    });
  });

  it('un JSON bueno con fallo dentro sigue siendo el fallo, no «servidor»', () => {
    const fallo = { motivo: 'degradado', intentos: 8, detalle: 'HTTP 503' } as const;
    const v = veredictoDeRespuesta(200, JSON.stringify({ ok: true, resumen: { fallo } }));
    expect(v).toEqual({ ok: false, fallo });
  });

  it('y un JSON bueno sin fallo devuelve el resumen', () => {
    const resumen = { fallo: null, leidos: 26, creados: 0, yaEstaban: 26 };
    expect(veredictoDeRespuesta(200, JSON.stringify({ ok: true, resumen }))).toEqual({
      ok: true,
      resumen,
    });
  });

  it('un error con su clave la conserva: el 403 no se convierte en «servidor»', () => {
    expect(veredictoDeRespuesta(403, JSON.stringify({ error: 'forbidden' }))).toEqual({
      ok: false,
      clave: 'forbidden',
    });
  });

  it('un cuerpo que es JSON pero no un objeto no cuela', () => {
    expect(veredictoDeRespuesta(200, 'null')).toEqual({
      ok: false,
      clave: 'servidor',
      status: 200,
    });
    expect(veredictoDeRespuesta(200, '"hola"')).toEqual({
      ok: false,
      clave: 'servidor',
      status: 200,
    });
  });
});
