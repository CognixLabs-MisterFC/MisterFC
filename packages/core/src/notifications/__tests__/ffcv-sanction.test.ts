import { describe, expect, it } from 'vitest';
import {
  FFCV_SANCTION_TAB,
  ffcvSanctionPushText,
  ffcvSanctionTeamId,
  ffcvSanctionWebPath,
} from '../ffcv-sanction';
import { nativeHrefForNotification } from '../native-route';
import { notificationFeedText } from '../feed-text';

/** `t` de mentira: devuelve la CLAVE y los valores, para afirmar cuál se eligió sin el copy. */
const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}(${JSON.stringify(values)})` : key;

const TEAM = '11111111-2222-4333-8444-555555555555';

/** El payload tal como lo escribe `ffcv_avisar_sanciones_nuevas` (migs 20261141/42). */
const payload = {
  group_id: '99999999-2222-4333-8444-555555555555',
  team_id: TEAM,
  team_name: 'Infantil A',
  person_kind: 'jugador',
  person_name: 'Pepe Pérez',
  sanctioned_on: '2026-12-20',
  round: 12,
  matches_banned: 2,
  reason: 'Doble amarilla',
};

describe('ffcv_sanction_new · destino', () => {
  it('web: la pantalla del equipo en la pestaña Sanciones', () => {
    expect(FFCV_SANCTION_TAB).toBe('sanciones');
    expect(ffcvSanctionWebPath(payload)).toBe(`/competicion/${TEAM}?tab=sanciones`);
  });

  it('sin team_id (o no string) no inventa destino', () => {
    expect(ffcvSanctionWebPath({ ...payload, team_id: undefined })).toBeNull();
    expect(ffcvSanctionWebPath({ ...payload, team_id: 7 })).toBeNull();
    expect(ffcvSanctionWebPath(null)).toBeNull();
    expect(ffcvSanctionTeamId([TEAM])).toBeUndefined();
  });

  it('push nativo, staff: competicion-equipo con teamId y tab (no `id`)', () => {
    const data = { type: 'ffcv_sanction_new', team_id: TEAM };
    expect(
      nativeHrefForNotification(
        'ffcv_sanction_new',
        data,
        'staff',
        new Set(['competicion-equipo']),
      ),
    ).toEqual({
      pathname: '/staff/competicion-equipo',
      params: { teamId: TEAM, tab: 'sanciones' },
    });
  });

  it('push nativo, dirección: lo mismo dentro de /direction', () => {
    expect(
      nativeHrefForNotification(
        'ffcv_sanction_new',
        { type: 'ffcv_sanction_new', team_id: TEAM },
        'direction',
        new Set(['competicion-equipo']),
      ),
    ).toEqual({
      pathname: '/direction/competicion-equipo',
      params: { teamId: TEAM, tab: 'sanciones' },
    });
  });

  it('push nativo sin team_id → Inicio del área, no la pantalla del equipo vacía', () => {
    expect(
      nativeHrefForNotification(
        'ffcv_sanction_new',
        { type: 'ffcv_sanction_new' },
        'staff',
        new Set(['competicion-equipo']),
      ),
    ).toEqual({ pathname: '/staff' });
  });

  it('los demás tipos siguen con `params.id` (el cambio no los toca)', () => {
    expect(
      nativeHrefForNotification(
        'new_message',
        { type: 'new_message', conversation_id: 'c1' },
        'staff',
        new Set(['mensajes']),
      ),
    ).toEqual({ pathname: '/staff/mensajes', params: { id: 'c1' } });
  });
});

describe('ffcv_sanction_new · texto', () => {
  it('campana: equipo y persona', () => {
    expect(notificationFeedText(t, 'ffcv_sanction_new', payload)).toBe(
      'ffcv_sanction_new_named({"person":"Pepe Pérez","team":"Infantil A"})',
    );
  });

  it('campana sin nombre o sin equipo → el genérico', () => {
    expect(notificationFeedText(t, 'ffcv_sanction_new', { ...payload, person_name: '' })).toBe(
      'ffcv_sanction_new',
    );
    expect(notificationFeedText(t, 'ffcv_sanction_new', { team_id: TEAM })).toBe(
      'ffcv_sanction_new',
    );
  });

  it('push: título con el equipo y cuerpo con la persona y los partidos', () => {
    expect(ffcvSanctionPushText(t, payload)).toEqual({
      title: 'push_title({"team":"Infantil A"})',
      body: 'push_body_matches({"person":"Pepe Pérez","matches":2})',
    });
  });

  it('push sin partidos de castigo (null, 0 o no entero) → solo el nombre', () => {
    for (const matches_banned of [null, 0, -1, 1.5, '2']) {
      expect(ffcvSanctionPushText(t, { ...payload, matches_banned }).body).toBe('Pepe Pérez');
    }
  });

  it('push sin equipo → título genérico; sin persona → cuerpo vacío', () => {
    expect(ffcvSanctionPushText(t, { person_name: 'Pepe Pérez' })).toEqual({
      title: 'push_title_generic',
      body: 'Pepe Pérez',
    });
    expect(ffcvSanctionPushText(t, { team_name: 'Infantil A', matches_banned: 2 }).body).toBe('');
  });
});
