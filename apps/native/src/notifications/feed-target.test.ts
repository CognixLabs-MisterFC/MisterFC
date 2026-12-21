import { describe, it, expect } from 'vitest';
import { directionFeedTarget, familyFeedTarget } from '@/notifications/feed-target';
import { availableScreensFor } from '@/notifications/available-screens';

/**
 * Imagen-2 — a dónde lleva el aviso de retirada del permiso de imagen en la app.
 *
 * Lo que se prueba es la asimetría, que es deliberada y fácil de "arreglar" por error:
 * dirección tiene ficha de jugador (`/direction/jugador?playerId`) y va a ella, porque
 * ahí está la foto que hay que quitar; el área de STAFF no tiene ficha (su consulta es
 * la lista del equipo, sin detalle), así que la fila NO navega. Un destino inventado
 * rebotaría en el AreaGuard y dejaría al entrenador en el inicio sin explicación.
 */

const PLAYER = 'b3f2c0d1-0000-4000-8000-000000000001';
const TYPE = 'image_consent_revoked';

describe('dirección', () => {
  it('va a la ficha del jugador, con su playerId', () => {
    expect(directionFeedTarget(TYPE, { player_id: PLAYER, consent_type: 'image_social' })).toEqual({
      pathname: '/direction/jugador',
      params: { playerId: PLAYER },
    });
  });

  it('sin player_id no inventa destino: fila informativa', () => {
    expect(directionFeedTarget(TYPE, { club_id: 'c1' })).toBeNull();
    expect(directionFeedTarget(TYPE, null)).toBeNull();
    expect(directionFeedTarget(TYPE, { player_id: '' })).toBeNull();
  });

  it('da igual cuál de los dos permisos sea: el sitio donde se actúa es el mismo', () => {
    const interna = directionFeedTarget(TYPE, { player_id: PLAYER, consent_type: 'image_internal' });
    const redes = directionFeedTarget(TYPE, { player_id: PLAYER, consent_type: 'image_social' });
    expect(interna).toEqual(redes);
  });
});

describe('familia y staff', () => {
  it('no navega: el área de staff no tiene ficha de jugador', () => {
    expect(familyFeedTarget(TYPE, { player_id: PLAYER, consent_type: 'image_internal' })).toBeNull();
  });
});

/**
 * Competición — el aviso de sanción nueva lleva a la pantalla del equipo, en la
 * pestaña Sanciones, DENTRO del área de quien lo recibe (el cuerpo técnico: staff o,
 * si es un director que está en el cuerpo técnico, dirección). Un destino en otra área
 * rebotaría en el AreaGuard.
 */
describe('ffcv_sanction_new', () => {
  const TEAM = 'b3f2c0d1-0000-4000-8000-0000000000aa';
  const SANCION = 'ffcv_sanction_new';

  it('staff (resolver compartido con familia): /staff/competicion-equipo con teamId y tab', () => {
    expect(familyFeedTarget(SANCION, { team_id: TEAM, person_name: 'Pepe' })).toEqual({
      pathname: '/staff/competicion-equipo',
      params: { teamId: TEAM, tab: 'sanciones' },
    });
  });

  it('dirección: /direction/competicion-equipo con teamId y tab', () => {
    expect(directionFeedTarget(SANCION, { team_id: TEAM })).toEqual({
      pathname: '/direction/competicion-equipo',
      params: { teamId: TEAM, tab: 'sanciones' },
    });
  });

  it('sin team_id no inventa destino', () => {
    expect(familyFeedTarget(SANCION, {})).toBeNull();
    expect(directionFeedTarget(SANCION, null)).toBeNull();
  });

  it('las dos áreas declaran la pantalla, o el push caería en el Inicio', () => {
    expect(availableScreensFor('staff').has('competicion-equipo')).toBe(true);
    expect(availableScreensFor('direction').has('competicion-equipo')).toBe(true);
  });
});
