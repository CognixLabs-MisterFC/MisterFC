import { describe, expect, it } from 'vitest';
import { crearFuenteApiFfcv } from '../fuentes/api-ffcv';
import { SECCIONES_WEB_CLUB, crearFuenteWebClub } from '../fuentes/web-club';
import type { FuenteFfcv, LecturaDeEquipo, PartidoLeido } from '../fuentes/fuente';
import type { EquipoParaImportar, EventoExistente } from '../importar';
import {
  CUBRE_DE_LA_FUENTE,
  aplicarPartidosFromClient,
  cambiosDelParche,
  estadoFinal,
  estadoParaPintar,
  normalizarWebDelClub,
  parcheDeLaFuente,
  proximaProgramada,
  seccionEjecutable,
  sincronizarLoteFromClient,
  sumaDelLote,
  type ResumenSincronizacion,
} from '../portal';
import type { FfcvFetch, PartidoFfcv } from '../types';
import { ACTOR, CFG, EQUIPO, FILA_J1_EN_LA_BASE, apiCompleta, cliente } from './dobles-ffcv';

/** La jornada 1 REAL del Infantil B ya mapeada: fuera, 10:30 de Madrid. */
const P1: PartidoFfcv = {
  acta: '26539172',
  jornada: 1,
  fechaHoraIso: '2026-10-18T08:30:00.000Z',
  horaDeRelleno: false,
  enCasa: false,
  rival: 'C.D. At. Nazaret C',
  codigoRival: '906821360',
  campo: 'Polideportivo Mpal. de Nazaret F-11',
  jugado: false,
};
/** La jornada 2 REAL: en casa, 16:00 de Madrid. */
const P2: PartidoFfcv = {
  acta: '26539179',
  jornada: 2,
  fechaHoraIso: '2026-10-24T14:00:00.000Z',
  horaDeRelleno: false,
  enCasa: true,
  rival: 'C.D. Jesuitas Valencia-S. Fútbol E',
  codigoRival: '900100100',
  campo: 'Polideportivo Mpal. Quatre Carreres F-11',
  jugado: false,
};
const EXISTENTE_J1 = FILA_J1_EN_LA_BASE as EventoExistente;
const PARTIDOS = { seccion: 'partidos', soloPorJugar: false, actorProfileId: ACTOR } as const;

describe('aplicarPartidosFromClient · sección partidos', () => {
  it('crea los que faltan y NO escribe los que ya están igual', async () => {
    const { db, inserciones, parches } = cliente({ eventos: [FILA_J1_EN_LA_BASE] });
    const r = await aplicarPartidosFromClient(db, EQUIPO, [P1, P2], PARTIDOS);
    expect(r).toMatchObject({ leidos: 2, yaEstaban: 1, creados: 1, omitidos: [], fallo: null });
    expect(inserciones).toHaveLength(1);
    expect(inserciones[0]).toMatchObject({ ffcv_match_code: '26539179' });
    expect(parches).toHaveLength(0);
  });

  it('la fila nueva lleva lo acordado, y el título con el orden local-visitante', async () => {
    const { db, inserciones } = cliente({ eventos: [] });
    await aplicarPartidosFromClient(db, EQUIPO, [P1], {
      ...PARTIDOS,
      direccionDe: (campo) =>
        campo === P1.campo ? 'Carrer Fernando Morais de la Horra, 46024 Valencia' : null,
    });
    expect(inserciones[0]).toEqual({
      club_id: EQUIPO.clubId,
      team_id: EQUIPO.teamId,
      type: 'match',
      title: 'C.D. At. Nazaret C - Infantil B',
      starts_at: '2026-10-18T08:30:00.000Z',
      ends_at: null,
      all_day: false,
      location_name: 'Polideportivo Mpal. de Nazaret F-11',
      location_address: 'Carrer Fernando Morais de la Horra, 46024 Valencia',
      opponent_name: 'C.D. At. Nazaret C',
      notes: null,
      created_by: ACTOR,
      ffcv_match_code: '26539172',
      ffcv_round: 1,
    });
  });

  it('si la lectura de events falla, NO escribe nada: duplicaría la temporada', async () => {
    const { db, inserciones } = cliente({ errorLectura: { message: 'boom' } });
    const r = await aplicarPartidosFromClient(db, EQUIPO, [P1], PARTIDOS);
    expect(r.fallo?.motivo).toBe('api');
    expect(inserciones).toHaveLength(0);
  });

  it('un 23505 es «ya estaba»; otro error de la base es un omitido con su motivo', async () => {
    const dup = cliente({ eventos: [], errorInsert: { message: 'duplicate key', code: '23505' } });
    const r1 = await aplicarPartidosFromClient(dup.db, EQUIPO, [P1], PARTIDOS);
    expect(r1).toMatchObject({ yaEstaban: 1, creados: 0, omitidos: [] });

    const chk = cliente({ eventos: [], errorInsert: { message: 'violates check constraint' } });
    const r2 = await aplicarPartidosFromClient(chk.db, EQUIPO, [P1], PARTIDOS);
    expect(r2.omitidos).toEqual([{ acta: '26539172', motivo: 'violates check constraint' }]);
  });

  it('la fuente mueve la hora y el partido se actualiza, solo con columnas de la FFCV', async () => {
    const { db, parches } = cliente({
      eventos: [{ ...FILA_J1_EN_LA_BASE, starts_at: '2026-10-17T08:30:00+00:00' }],
    });
    const r = await aplicarPartidosFromClient(db, EQUIPO, [P1], PARTIDOS);
    expect(r.actualizados).toEqual([{ acta: '26539172', cambios: ['fecha'] }]);
    // El doble revienta si el parche lleva notas, aprobación o cancelación.
    expect(parches[0]).toMatchObject({ starts_at: '2026-10-18T08:30:00.000Z' });
  });

  it('REGLA c: en un partido por jugar la fuente manda también en rival y título', async () => {
    // Medido el 19-12-2026: «C.D. Apolo A» en la base, «Apolo B» en la web.
    const { db, parches } = cliente({ eventos: [FILA_J1_EN_LA_BASE] });
    const r = await aplicarPartidosFromClient(
      db,
      EQUIPO,
      [{ ...P1, rival: 'C.D. At. Nazaret D' }],
      PARTIDOS,
    );
    expect(r.actualizados).toEqual([{ acta: '26539172', cambios: ['titulo', 'rival'] }]);
    expect(parches[0]).toMatchObject({
      title: 'C.D. At. Nazaret D - Infantil B',
      opponent_name: 'C.D. At. Nazaret D',
    });
  });

  it('un update que falla va a omitidos y no se come el equipo', async () => {
    const { db } = cliente({
      eventos: [{ ...FILA_J1_EN_LA_BASE, starts_at: '2026-10-17T08:30:00+00:00' }],
      errorUpdate: { message: 'violates check constraint' },
    });
    const r = await aplicarPartidosFromClient(db, EQUIPO, [P1], PARTIDOS);
    expect(r.actualizados).toEqual([]);
    expect(r.omitidos).toEqual([{ acta: '26539172', motivo: 'violates check constraint' }]);
    expect(r.fallo).toBeNull();
  });
});

describe('REGLA a · la web solo toca los partidos por jugar', () => {
  // Medido el 19-12-2026: la web y la base no coinciden en la hora de 109 de los 135
  // partidos jugados, y 5 actas pasadas se habrían dado de alta otra vez.
  const JUGADO_MOVIDO = { ...P1, jugado: true, fechaHoraIso: '2026-10-18T09:30:00.000Z' };

  it('un jugado que ya existe NO se repasa aunque la fuente diga otra hora', async () => {
    const { db, parches } = cliente({ eventos: [FILA_J1_EN_LA_BASE] });
    const r = await aplicarPartidosFromClient(db, EQUIPO, [JUGADO_MOVIDO], {
      ...PARTIDOS,
      soloPorJugar: true,
    });
    expect(parches).toHaveLength(0);
    expect(r).toMatchObject({ jugadosSinTocar: 1, actualizados: [], yaEstaban: 0 });
  });

  it('un jugado que no existe NO se da de alta (las 5 actas duplicadas)', async () => {
    const { db, inserciones } = cliente({ eventos: [] });
    const r = await aplicarPartidosFromClient(db, EQUIPO, [{ ...P2, jugado: true }], {
      ...PARTIDOS,
      soloPorJugar: true,
    });
    expect(inserciones).toHaveLength(0);
    expect(r.jugadosSinTocar).toBe(1);
  });

  it('CONTROL: sin la regla, ese mismo jugado sí se repasa', async () => {
    const { db, parches } = cliente({ eventos: [FILA_J1_EN_LA_BASE] });
    await aplicarPartidosFromClient(db, EQUIPO, [JUGADO_MOVIDO], PARTIDOS);
    expect(parches).toHaveLength(1);
  });
});

describe('REGLA b · ninguna fuente borra lo que no trae', () => {
  const CON_DIRECCION = { ...FILA_J1_EN_LA_BASE, location_address: 'Carrer Fernando Morais' };

  it('sin dirección en la fuente, la dirección guardada se queda (los 317)', async () => {
    const { db, parches } = cliente({ eventos: [CON_DIRECCION] });
    const r = await aplicarPartidosFromClient(db, EQUIPO, [P1], {
      ...PARTIDOS,
      direccionDe: () => null,
    });
    expect(parches).toHaveLength(0);
    expect(r.yaEstaban).toBe(1);
  });

  it('y si a la vez cambia la hora, el parche lleva la hora y NO la dirección', async () => {
    const { db, parches } = cliente({
      eventos: [{ ...CON_DIRECCION, starts_at: '2026-10-17T08:30:00+00:00' }],
    });
    await aplicarPartidosFromClient(db, EQUIPO, [P1], PARTIDOS);
    expect(parches).toHaveLength(1);
    expect(parches[0]).not.toHaveProperty('location_address');
  });

  it('un campo vacío en la fuente no borra el nombre del campo', async () => {
    const { db, parches } = cliente({ eventos: [FILA_J1_EN_LA_BASE] });
    await aplicarPartidosFromClient(db, EQUIPO, [{ ...P1, campo: '' }], PARTIDOS);
    expect(parches).toHaveLength(0);
  });

  it('la hora de relleno del MISMO día no pisa la hora de verdad', async () => {
    // 09:00 de Madrid es la de relleno; el partido estaba a las 10:30 de ese día.
    const { db, parches } = cliente({ eventos: [FILA_J1_EN_LA_BASE] });
    const r = await aplicarPartidosFromClient(
      db,
      EQUIPO,
      [{ ...P1, horaDeRelleno: true, fechaHoraIso: '2026-10-18T07:00:00.000Z' }],
      PARTIDOS,
    );
    expect(parches).toHaveLength(0);
    expect(r.conHoraDeRelleno).toBe(1);
  });

  it('pero si el DÍA cambia, entra el día nuevo aunque sea con la hora de relleno', async () => {
    const { db, parches } = cliente({ eventos: [FILA_J1_EN_LA_BASE] });
    await aplicarPartidosFromClient(
      db,
      EQUIPO,
      [{ ...P1, horaDeRelleno: true, fechaHoraIso: '2026-10-25T07:00:00.000Z' }],
      PARTIDOS,
    );
    expect(parches[0]).toMatchObject({ starts_at: '2026-10-25T07:00:00.000Z' });
  });
});

describe('las secciones horarios y campos', () => {
  const MOVIDO = {
    ...FILA_J1_EN_LA_BASE,
    starts_at: '2026-10-17T08:30:00+00:00',
    location_name: 'Campo viejo',
    title: 'Título viejo',
  };

  it('horarios: el parche lleva SOLO la fecha, y no da de alta lo que falta', async () => {
    const { db, parches, inserciones } = cliente({ eventos: [MOVIDO] });
    const r = await aplicarPartidosFromClient(db, EQUIPO, [P1, P2], {
      ...PARTIDOS,
      seccion: 'horarios',
    });
    expect(parches).toEqual([{ starts_at: '2026-10-18T08:30:00.000Z' }]);
    expect(inserciones).toHaveLength(0);
    expect(r.creados).toBe(0);
  });

  it('campos: el parche lleva SOLO el campo y su dirección, y no da de alta', async () => {
    const { db, parches, inserciones } = cliente({ eventos: [MOVIDO] });
    await aplicarPartidosFromClient(db, EQUIPO, [P1, P2], {
      ...PARTIDOS,
      seccion: 'campos',
      direccionDe: () => 'Carrer Fernando Morais de la Horra, 46024 Valencia',
    });
    expect(parches).toEqual([
      {
        location_name: 'Polideportivo Mpal. de Nazaret F-11',
        location_address: 'Carrer Fernando Morais de la Horra, 46024 Valencia',
      },
    ]);
    expect(inserciones).toHaveLength(0);
  });
});

describe('parcheDeLaFuente y cambiosDelParche', () => {
  const FILA = {
    starts_at: '2026-10-18T08:30:00.000Z',
    title: 'C.D. At. Nazaret C - Infantil B',
    location_name: 'Polideportivo Mpal. de Nazaret F-11',
    location_address: null,
    opponent_name: 'C.D. At. Nazaret C',
    ffcv_round: 1,
  };

  it('LA TRAMPA: el mismo instante escrito distinto NO es un cambio', () => {
    const parche = parcheDeLaFuente(EXISTENTE_J1, FILA, ['starts_at'], false);
    expect(cambiosDelParche(EXISTENTE_J1, parche)).toEqual([]);
  });

  it('cada columna cambiada sale con su nombre', () => {
    const todas = [
      'starts_at',
      'title',
      'location_name',
      'location_address',
      'opponent_name',
      'ffcv_round',
    ] as const;
    const cambios = cambiosDelParche(
      EXISTENTE_J1,
      parcheDeLaFuente(
        EXISTENTE_J1,
        {
          starts_at: '2026-10-18T09:00:00.000Z',
          title: 'otro',
          location_name: 'otro',
          location_address: 'una calle',
          opponent_name: 'otro',
          ffcv_round: 2,
        },
        todas,
        false,
      ),
    );
    expect(cambios).toEqual(['fecha', 'titulo', 'campo', 'direccion', 'rival', 'jornada']);
  });

  it('una fecha ilegible en la base cuenta como cambio, no como igual', () => {
    const roto = { ...EXISTENTE_J1, starts_at: 'no es una fecha' };
    expect(cambiosDelParche(roto, { starts_at: FILA.starts_at })).toEqual(['fecha']);
  });

  it('el parche deja fuera lo nulo y lo vacío, y lo que la sección no escribe', () => {
    const parche = parcheDeLaFuente(
      EXISTENTE_J1,
      { ...FILA, location_name: '  ' },
      ['starts_at', 'location_name', 'location_address'],
      false,
    );
    expect(parche).toEqual({ starts_at: FILA.starts_at });
  });
});

// ════════════════════════════════════════════════════════════════════════════════════
// UN LOTE: la fuente se lee una vez y se aplica equipo a equipo, aislados.
// ════════════════════════════════════════════════════════════════════════════════════

const OTRO: EquipoParaImportar = {
  ...EQUIPO,
  teamId: 'b0000000-0000-4000-8000-000000000002',
  nombre: 'Infantil C',
  ffcvTeamCode: '900463025',
};

function fuenteFalsa(
  id: FuenteFfcv['id'],
  lecturas: Record<string, LecturaDeEquipo>,
): FuenteFfcv & { pedidos: string[][] } {
  const pedidos: string[][] = [];
  return {
    id,
    cubre: SECCIONES_WEB_CLUB,
    pedidos,
    leerPartidos: async (equipos) => {
      pedidos.push(equipos.map((e) => e.codigoEquipo));
      const m = new Map<string, LecturaDeEquipo>();
      for (const e of equipos) {
        const l = lecturas[e.codigoEquipo];
        if (l) m.set(e.codigoEquipo, l);
      }
      return m;
    },
  };
}
const leido = (p: PartidoFfcv): PartidoLeido => ({ ...p, suspendido: false });
const LOTE = {
  seccion: 'partidos',
  alcance: { tipo: 'temporada' },
  actorProfileId: ACTOR,
} as const;

describe('sincronizarLoteFromClient', () => {
  it('lee la fuente UNA vez para todo el lote', async () => {
    const { db } = cliente({ eventos: [] });
    const fuente = fuenteFalsa('web_club', {
      [EQUIPO.ffcvTeamCode]: { ok: true, datos: [leido(P1)] },
      [OTRO.ffcvTeamCode]: { ok: true, datos: [leido(P2)] },
    });
    await sincronizarLoteFromClient(db, fuente, [EQUIPO, OTRO], LOTE);
    expect(fuente.pedidos).toEqual([[EQUIPO.ffcvTeamCode, OTRO.ffcvTeamCode]]);
  });

  it('el fallo de un equipo no impide el siguiente, y un equipo sin lectura es fallo', async () => {
    const { db, inserciones } = cliente({ eventos: [] });
    const fuente = fuenteFalsa('web_club', {
      [EQUIPO.ffcvTeamCode]: { ok: false, fallo: { motivo: 'http', status: 503 } },
      [OTRO.ffcvTeamCode]: { ok: true, datos: [leido(P2)] },
    });
    const tercero = { ...OTRO, teamId: 'c', ffcvTeamCode: '999' };
    const rs = await sincronizarLoteFromClient(db, fuente, [EQUIPO, OTRO, tercero], LOTE);
    expect(rs.map((r) => r.fallo?.motivo ?? null)).toEqual(['http', null, 'api']);
    expect(rs[1]?.creados).toBe(1);
    expect(inserciones).toHaveLength(1);
  });

  it('la regla a va por FUENTE: la web salta el jugado y la API lo escribe', async () => {
    const jugado = { ...leido(P1), jugado: true };
    const web = cliente({ eventos: [] });
    await sincronizarLoteFromClient(
      web.db,
      fuenteFalsa('web_club', { [EQUIPO.ffcvTeamCode]: { ok: true, datos: [jugado] } }),
      [EQUIPO],
      LOTE,
    );
    expect(web.inserciones).toHaveLength(0);

    const api = cliente({ eventos: [] });
    await sincronizarLoteFromClient(
      api.db,
      fuenteFalsa('api_ffcv', { [EQUIPO.ffcvTeamCode]: { ok: true, datos: [jugado] } }),
      [EQUIPO],
      LOTE,
    );
    expect(api.inserciones).toHaveLength(1);
  });

  it('EL CASO MEDIDO de F-4, por la fuente API: el partido en casa lleva la dirección del campo propio', async () => {
    const { db, inserciones } = cliente({ eventos: [] });
    const cfg = { ...CFG, fetchImpl: apiCompleta({}) };
    const rs = await sincronizarLoteFromClient(db, crearFuenteApiFfcv(cfg), [EQUIPO], {
      ...LOTE,
      direcciones: {
        mapa: {
          'Polideportivo Mpal. de Nazaret F-11':
            'Carrer Fernando Morais de la Horra, 46024 Valencia',
        },
        cfg,
      },
    });
    expect(rs[0]?.fallo).toBeNull();
    expect(rs[0]?.creados).toBe(2);
    const enCasa = inserciones.find((i) => i.ffcv_match_code === '26539179');
    expect(enCasa?.location_address).toBe('Carrer d`Angel de Villena, s/n, 46013 Valencia');
    const fuera = inserciones.find((i) => i.ffcv_match_code === '26539172');
    expect(fuera?.location_address).toBe('Carrer Fernando Morais de la Horra, 46024 Valencia');
  });

  it('en horarios NO pide la ficha del equipo: no escribe direcciones', async () => {
    const urls: string[] = [];
    const base = apiCompleta({});
    const contando: FfcvFetch = async (url, init) => {
      urls.push(url);
      return base(url, init);
    };
    const cfg = { ...CFG, fetchImpl: contando };
    const { db } = cliente({ eventos: [FILA_J1_EN_LA_BASE] });
    await sincronizarLoteFromClient(db, crearFuenteApiFfcv(cfg), [EQUIPO], {
      ...LOTE,
      seccion: 'horarios',
      direcciones: { mapa: {}, cfg },
    });
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.some((u) => u.includes('ver_equipo'))).toBe(false);
  });
});

describe('qué se puede lanzar', () => {
  it('la web cubre partidos y horarios; campos y las que no escriben, no', () => {
    const web = { cubre: SECCIONES_WEB_CLUB };
    expect(seccionEjecutable(web, 'partidos')).toBe(true);
    expect(seccionEjecutable(web, 'horarios')).toBe(true);
    expect(seccionEjecutable(web, 'campos')).toBe(false);
    expect(seccionEjecutable(web, 'resultados')).toBe(false);
  });

  it('aunque una fuente declarase sanciones, no hay nada que escribir', () => {
    expect(seccionEjecutable({ cubre: new Set(['sanciones'] as const) }, 'sanciones')).toBe(false);
  });

  it('CUBRE_DE_LA_FUENTE es lo que declara cada fuente, no una lista aparte', () => {
    expect(CUBRE_DE_LA_FUENTE.web_club).toBe(
      crearFuenteWebClub({ base: 'https://www.udfonteta.es' }).cubre,
    );
    expect(CUBRE_DE_LA_FUENTE.api_ffcv).toBe(crearFuenteApiFfcv().cubre);
  });

  it('la API cubre campos', () => {
    expect(seccionEjecutable(crearFuenteApiFfcv(), 'campos')).toBe(true);
  });
});

describe('el registro de cada descarga', () => {
  const AHORA = '2026-12-19T12:00:00.000Z';

  it('una en curso de hace más de 30 min se pinta como interrumpida', () => {
    expect(estadoParaPintar({ status: 'running', started_at: '2026-12-19T11:50:00Z' }, AHORA)).toBe(
      'running',
    );
    expect(estadoParaPintar({ status: 'running', started_at: '2026-12-19T11:00:00Z' }, AHORA)).toBe(
      'interrumpida',
    );
    expect(estadoParaPintar({ status: 'ok', started_at: '2026-12-01T11:00:00Z' }, AHORA)).toBe(
      'ok',
    );
  });

  it('el estado final sale de cómo le fue a cada equipo', () => {
    expect(estadoFinal(15, 0)).toBe('ok');
    expect(estadoFinal(14, 1)).toBe('partial');
    expect(estadoFinal(0, 15)).toBe('failed');
    // Si no llegó ningún lote no hay nada contado, y eso no es «todo bien».
    expect(estadoFinal(0, 0)).toBe('failed');
  });

  it('la suma del lote cuenta los equipos y los partidos', () => {
    const base: ResumenSincronizacion = {
      teamId: 't',
      nombre: 'n',
      leidos: 3,
      creados: 1,
      yaEstaban: 1,
      omitidos: [{ acta: '1', motivo: 'm' }],
      actualizados: [{ acta: '2', cambios: ['fecha'] }],
      conHoraDeRelleno: 0,
      fallo: null,
      jugadosSinTocar: 0,
    };
    expect(sumaDelLote([base, { ...base, fallo: { motivo: 'http', status: 500 } }])).toEqual({
      teams_ok: 1,
      teams_failed: 1,
      read_count: 6,
      created: 2,
      updated: 2,
      unchanged: 2,
      omitted: 2,
    });
  });
});

describe('proximaProgramada · las noches de Jose', () => {
  // El 19-12-2026 es SÁBADO.
  const SABADO = '2026-12-19T12:00:00.000Z';

  it('partidos: la noche del lunes al martes', () => {
    expect(proximaProgramada('partidos', SABADO)).toEqual({
      desde: '2026-12-21',
      hasta: '2026-12-22',
    });
  });

  it('resultados y clasificaciones: la del domingo al lunes', () => {
    expect(proximaProgramada('resultados', SABADO)).toEqual({
      desde: '2026-12-20',
      hasta: '2026-12-21',
    });
    expect(proximaProgramada('clasificaciones', SABADO)).toEqual({
      desde: '2026-12-20',
      hasta: '2026-12-21',
    });
  });

  it('sanciones: la del miércoles al jueves', () => {
    expect(proximaProgramada('sanciones', SABADO)).toEqual({
      desde: '2026-12-23',
      hasta: '2026-12-24',
    });
  });

  it('horarios y campos no tienen frecuencia', () => {
    expect(proximaProgramada('horarios', SABADO)).toBeNull();
    expect(proximaProgramada('campos', SABADO)).toBeNull();
  });

  it('el día cuenta en Madrid: las 23:30Z del sábado ya son domingo, y es esta noche', () => {
    expect(proximaProgramada('resultados', '2026-12-19T23:30:00.000Z')).toEqual({
      desde: '2026-12-20',
      hasta: '2026-12-21',
    });
    expect(proximaProgramada('partidos', '2026-12-19T23:30:00.000Z')).toEqual({
      desde: '2026-12-21',
      hasta: '2026-12-22',
    });
  });
});

describe('normalizarWebDelClub', () => {
  it('se queda con el origen aunque se pegue con ruta y barra', () => {
    expect(normalizarWebDelClub(' https://www.udfonteta.es/partidos/ ')).toBe(
      'https://www.udfonteta.es',
    );
  });

  it('rechaza lo que el CHECK de la tabla rechazaría', () => {
    expect(normalizarWebDelClub('http://www.udfonteta.es')).toBeNull();
    expect(normalizarWebDelClub('udfonteta.es')).toBeNull();
    expect(normalizarWebDelClub('https://usuario:clave@www.udfonteta.es')).toBeNull();
  });
});
