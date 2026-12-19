import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mapearPartido } from '../calendario';
import { describirFallo } from '../client';
import {
  crearFuente,
  crearFuenteApiFfcv,
  crearFuenteWebClub,
  cubreSeccion,
  esDescanso,
  extraerFixtures,
  filtrarPendientes,
  jornadaSiguienteDelGrupo,
  payloadDeNext,
  repartirPorEquipo,
  SECCIONES_FFCV,
  type EquipoDeFuente,
  type LecturaDeEquipo,
  type PartidoWebCrudo,
} from '../fuentes/index';
import type { FfcvFetch, PartidoCrudo } from '../types';

/**
 * El HTML REAL de `udfonteta.es/partidos`, leído el 19-12-2026 y recortado: el Infantil B
 * entero (26 partidos) y dos del Benjamín A — su descanso y un partido sin hora. El trozo
 * de RSC se ha vuelto a codificar con el mismo escape que usa Next (`&` → `\u0026`), y
 * se comprobó antes que ese codificador reproduce el original byte a byte. Los nombres de
 * los entrenadores, que no usa el lector, están sustituidos.
 */
const HTML = readFileSync(
  new URL('./fixtures/web-club-partidos.html.txt', import.meta.url),
  'utf8',
);

const INFANTIL_B: EquipoDeFuente = {
  codigoEquipo: '15140',
  temporada: '22',
  competicion: '905431987',
  grupo: '905432005',
};
const BENJAMIN_A: EquipoDeFuente = {
  codigoEquipo: '15142',
  temporada: '22',
  competicion: '905432293',
  grupo: '905432296',
};

const TEMPORADA = { tipo: 'temporada' } as const;
/** Sábado 19-12-2026 a mediodía: la jornada 9 del Infantil B es mañana. */
const AHORA = '2026-12-19T12:00:00.000Z';

function fixtures(): PartidoWebCrudo[] {
  const f = extraerFixtures(payloadDeNext(HTML));
  if (!f) throw new Error('el fixture no trae fixtures');
  return f;
}

function datos(l: LecturaDeEquipo | undefined) {
  if (!l || !l.ok)
    throw new Error(`lectura fallida: ${l && !l.ok ? describirFallo(l.fallo) : 'ausente'}`);
  return l.datos;
}

function htmlFetch(html: string, status = 200): { fetchImpl: FfcvFetch; urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    fetchImpl: async (url) => {
      urls.push(url);
      return new Response(html, { status });
    },
  };
}

describe('web del club · el payload real', () => {
  it('saca los 28 partidos del trozo de Next, ignorando los push que no son cadena', () => {
    expect(fixtures()).toHaveLength(28);
  });

  it('el Infantil B: 26 partidos, la jornada 1 en hora de Madrid, fuera y jugada', () => {
    const ps = datos(repartirPorEquipo(fixtures(), [INFANTIL_B], TEMPORADA).get('15140'));
    expect(ps).toHaveLength(26);
    expect(ps[0]).toEqual({
      acta: '26539172',
      jornada: 1,
      // 17-10-2026 18:06 en Madrid, todavía en horario de verano (UTC+2).
      fechaHoraIso: '2026-10-17T16:06:00.000Z',
      horaDeRelleno: false,
      enCasa: false,
      rival: 'C.D. At. Nazaret C',
      codigoRival: '906821360',
      campo: 'Polideportivo Mpal. de Nazaret F-11',
      jugado: true,
      suspendido: false,
    });
  });

  it('la jornada 2 cae el día del cambio de hora: 09:00 de Madrid ya en invierno es 08:00Z', () => {
    const ps = datos(repartirPorEquipo(fixtures(), [INFANTIL_B], TEMPORADA).get('15140'));
    const j2 = ps.find((p) => p.jornada === 2);
    expect(j2?.fechaHoraIso).toBe('2026-10-25T08:00:00.000Z');
    expect(j2?.enCasa).toBe(true);
  });

  it('el acta de la web es la misma que da la API: la clave de idempotencia no cambia con la fuente', () => {
    // La jornada 1 del Infantil B tal como la dio la API el 2026-10-12 (literal de
    // calendario.test.ts). La FFCV la movió de fecha después; el acta es la misma.
    const deLaApi: PartidoCrudo = {
      campo: 'Polideportivo Mpal. de Nazaret F-11',
      cod_equipo_local: '906821360',
      cod_equipo_visitante: '15140',
      codacta: '26539172',
      estado: '0',
      fecha: '18/10/2026',
      hora: '10:30',
      local: "C.D. At. Nazaret 'C'",
      visitante: "U.D. Fonteta 'B'",
    };
    const api = mapearPartido(deLaApi, 1, '15140');
    const web = datos(repartirPorEquipo(fixtures(), [INFANTIL_B], TEMPORADA).get('15140'))[0];
    expect(web?.acta).toBe(api?.acta);
    expect(web?.rival).toBe(api?.rival);
  });

  it('el descanso del Benjamín A no es un partido; el partido sin hora entra con la de relleno', () => {
    const ps = datos(repartirPorEquipo(fixtures(), [BENJAMIN_A], TEMPORADA).get('15142'));
    expect(ps.map((p) => p.acta)).toEqual(['26570312']);
    expect(ps[0]?.horaDeRelleno).toBe(true);
    // 25-04-2027 a las 09:00 de relleno, en horario de verano.
    expect(ps[0]?.fechaHoraIso).toBe('2027-04-25T07:00:00.000Z');
  });
});

describe('web del club · pendientes', () => {
  it('con todo lo pasado jugado, trae solo la jornada siguiente', () => {
    const ps = datos(
      repartirPorEquipo(fixtures(), [INFANTIL_B], { tipo: 'pendientes', ahoraIso: AHORA }).get(
        '15140',
      ),
    );
    expect(ps.map((p) => [p.jornada, p.acta])).toEqual([[9, '26539231']]);
  });

  it('un partido pasado SIN acta cerrada (un aplazado) entra con la siguiente', () => {
    const fx = fixtures().map((f) => {
      if (f.match_id !== 26539224) return f;
      const { ffcv_sheet_closed: _cerrada, ...resto } = f;
      return { ...resto, estado: 'suspendido', suspended: true };
    });
    const ps = datos(
      repartirPorEquipo(fx, [INFANTIL_B], { tipo: 'pendientes', ahoraIso: AHORA }).get('15140'),
    );
    expect(ps.map((p) => p.jornada)).toEqual([8, 9]);
    expect(ps[0]?.suspendido).toBe(true);
  });

  it('un equipo sin nada pendiente no es un fallo en pendientes, y sí en temporada', () => {
    const ajeno: EquipoDeFuente = { ...INFANTIL_B, codigoEquipo: '99999' };
    const pend = repartirPorEquipo(fixtures(), [ajeno], { tipo: 'pendientes', ahoraIso: AHORA });
    expect(datos(pend.get('99999'))).toEqual([]);
    const temp = repartirPorEquipo(fixtures(), [ajeno], TEMPORADA).get('99999');
    expect(temp?.ok).toBe(false);
  });
});

describe('web del club · falla cerrado', () => {
  it('un partido de otro grupo tumba a SU equipo y no al de al lado', () => {
    const otroGrupo = { ...INFANTIL_B, grupo: '905432002' };
    const r = repartirPorEquipo(fixtures(), [otroGrupo, BENJAMIN_A], TEMPORADA);
    const ib = r.get('15140');
    expect(ib?.ok).toBe(false);
    if (ib && !ib.ok) expect(describirFallo(ib.fallo)).toContain('grupo 905432005');
    expect(r.get('15142')?.ok).toBe(true);
  });

  it('un partido nuestro con la fecha ilegible tumba al equipo entero', () => {
    const fx = fixtures().map((f) =>
      f.match_id === 26539300 ? { ...f, match_date: '13/03/2027' } : f,
    );
    const r = repartirPorEquipo(fx, [INFANTIL_B], TEMPORADA).get('15140');
    expect(r?.ok).toBe(false);
    if (r && !r.ok) expect(describirFallo(r.fallo)).toContain('26539300');
  });

  it('una página sin `fixtures` es fallo para todos, con el mismo motivo', async () => {
    const { fetchImpl } = htmlFetch('<html><script>self.__next_f.push([1,"nada"])</script></html>');
    const fuente = crearFuenteWebClub({ base: 'https://club.test/', fetchImpl });
    const r = await fuente.leerPartidos([INFANTIL_B, BENJAMIN_A], TEMPORADA);
    for (const codigo of ['15140', '15142']) {
      const l = r.get(codigo);
      expect(l?.ok).toBe(false);
      if (l && !l.ok) expect(l.fallo.motivo).toBe('no_json');
    }
  });

  it('un HTTP de error es fallo http, y la URL es /partidos sin barra doble', async () => {
    const { fetchImpl, urls } = htmlFetch('caído', 503);
    const fuente = crearFuenteWebClub({ base: 'https://club.test/', fetchImpl });
    const l = (await fuente.leerPartidos([INFANTIL_B], TEMPORADA)).get('15140');
    expect(urls).toEqual(['https://club.test/partidos']);
    expect(l?.ok === false && l.fallo).toEqual({ motivo: 'http', status: 503 });
  });

  it('por la red: una sola petición para todos los equipos', async () => {
    const { fetchImpl, urls } = htmlFetch(HTML);
    const fuente = crearFuenteWebClub({ base: 'https://club.test', fetchImpl });
    const r = await fuente.leerPartidos([INFANTIL_B, BENJAMIN_A], TEMPORADA);
    expect(urls).toHaveLength(1);
    expect(datos(r.get('15140'))).toHaveLength(26);
    expect(datos(r.get('15142'))).toHaveLength(1);
  });
});

describe('api de la FFCV · pendientes', () => {
  const CFG = { token: 'a'.repeat(64), esperar: async () => {}, intentos: 1 };
  const nuestro = (
    acta: string,
    fecha: string,
    extra: Partial<PartidoCrudo> = {},
  ): PartidoCrudo => ({
    codacta: acta,
    fecha,
    hora: '10:00',
    campo: 'Campo',
    local: "U.D. Fonteta 'B'",
    visitante: "Rival 'A'",
    cod_equipo_local: '15140',
    cod_equipo_visitante: '777',
    estado: '0',
    ...extra,
  });

  it('pide la lista de jornadas, la siguiente y las aplazadas; nada más', async () => {
    const llamadas: string[] = [];
    const fetchImpl: FfcvFetch = async (url) => {
      llamadas.push(url);
      let body: unknown = {};
      if (url.includes('jornadas_fetch')) {
        body = {
          estado: '1',
          jornadas: [
            { codjornada: '7', fecha_jornada: '28-11-2026' },
            { codjornada: '8', fecha_jornada: '12-12-2026' },
            { codjornada: '9', fecha_jornada: '20-12-2026' },
            { codjornada: '10', fecha_jornada: '10-01-2027' },
          ],
        };
      } else if (url.includes('cod_jornada=7')) {
        body = { estado: '1', jornada: '7', partidos: [nuestro('7001', '28/11/2026')] };
      } else if (url.includes('cod_jornada=9')) {
        body = {
          estado: '1',
          jornada: '9',
          partidos: [
            nuestro('9001', '20/12/2026'),
            // El descanso, como lo pinta la API: sin hora y sin rival de verdad.
            nuestro('9002', '20/12/2026', {
              hora: '',
              local: 'Descansa',
              cod_equipo_local: '',
              cod_equipo_visitante: '15140',
            }),
          ],
        };
      }
      return new Response(JSON.stringify(body), { status: 200 });
    };
    const fuente = crearFuenteApiFfcv({ ...CFG, fetchImpl });
    const r = await fuente.leerPartidos([INFANTIL_B], {
      tipo: 'pendientes',
      ahoraIso: AHORA,
      aplazadas: new Map([['15140', [7]]]),
    });

    const pedidas = llamadas
      .filter((u) => u.includes('resultados_por_grupo_jornada'))
      .map((u) => new URL(u).searchParams.get('cod_jornada'));
    expect(pedidas).toEqual(['7', '9']);
    // La 7 es pasada y sigue sin jugar (estado '0'): entra. El descanso de la 9, no.
    expect(datos(r.get('15140')).map((p) => p.acta)).toEqual(['7001', '9001']);
  });

  it('la jornada siguiente se decide con el DÍA de Madrid, no con el de UTC', () => {
    const jornadas = [
      { codjornada: '8', fecha_jornada: '19-12-2026' },
      { codjornada: '9', fecha_jornada: '20-12-2026' },
    ];
    // 23:30Z del 19 son las 00:30 del 20 en Madrid: la 8 ya es pasado.
    expect(jornadaSiguienteDelGrupo(jornadas, '2026-12-19T23:30:00.000Z')).toBe(9);
    expect(jornadaSiguienteDelGrupo(jornadas, '2026-12-19T22:30:00.000Z')).toBe(8);
    expect(jornadaSiguienteDelGrupo(jornadas, '2027-06-01T10:00:00.000Z')).toBeNull();
  });
});

describe('filtrarPendientes', () => {
  const p = (jornada: number, fechaHoraIso: string, jugado: boolean) => ({
    jornada,
    fechaHoraIso,
    jugado,
  });

  it('la jornada siguiente entra entera, también lo que ya se jugó de ella', () => {
    const ps = [
      p(5, '2026-12-12T10:00:00.000Z', true),
      p(6, '2026-12-18T19:00:00.000Z', true), // viernes de la jornada 6, ya jugado
      p(6, '2026-12-20T10:00:00.000Z', false),
      p(7, '2027-01-10T10:00:00.000Z', false),
    ];
    expect(filtrarPendientes(ps, AHORA).map((x) => x.fechaHoraIso)).toEqual([
      '2026-12-18T19:00:00.000Z',
      '2026-12-20T10:00:00.000Z',
    ]);
  });
});

describe('el descanso', () => {
  it('se reconoce por el código -1 o por el nombre, y un rival de verdad no', () => {
    expect(esDescanso({ rival: 'Descansa', codigoRival: '' })).toBe(true);
    expect(esDescanso({ rival: 'Otro', codigoRival: '-1' })).toBe(true);
    expect(esDescanso({ rival: 'C.D. Descansa Mucho', codigoRival: '123' })).toBe(false);
  });
});

describe('cada fuente declara lo que cubre', () => {
  it('la web del club: partidos y horarios; nada de clasificación ni sanciones', () => {
    const web = crearFuenteWebClub({ base: 'https://club.test' });
    expect(SECCIONES_FFCV.filter((s) => cubreSeccion(web, s))).toEqual(['partidos', 'horarios']);
  });

  it('la API: partidos, horarios y campos; las sanciones no se piden', () => {
    const api = crearFuenteApiFfcv();
    expect(SECCIONES_FFCV.filter((s) => cubreSeccion(api, s))).toEqual([
      'partidos',
      'horarios',
      'campos',
    ]);
  });

  it('el ajuste: cada id da su fuente, y la web sin su URL no se crea', () => {
    expect(crearFuente('web_club', {})).toEqual({ ok: false, motivo: 'sin_web_del_club' });
    const web = crearFuente('web_club', { webClub: { base: 'https://club.test' } });
    expect(web.ok && web.fuente.id).toBe('web_club');
    const api = crearFuente('api_ffcv', {});
    expect(api.ok && api.fuente.id).toBe('api_ffcv');
  });
});
