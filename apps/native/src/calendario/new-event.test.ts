import { describe, expect, it } from 'vitest';
import { EVENT_TYPES, parseSingleTeamEventInput } from '@misterfc/core';
import {
  NEW_EVENT_TYPES,
  buildNewEventBody,
  typeHasOpponent,
  type NewEventForm,
} from './new-event';

const TEAM = '22222222-2222-4222-8222-222222222222';

const form = (over: Partial<NewEventForm> = {}): NewEventForm => ({
  type: 'training',
  teamId: TEAM,
  title: 'Entreno',
  date: { year: 2027, month: 0, day: 12 },
  start: { hour: 18, minute: 30 },
  end: { hour: 20, minute: 0 },
  location: '',
  opponent: '',
  ...over,
});

describe('buildNewEventBody (punto 1: nuevo evento en la app)', () => {
  it('las horas son del CLUB: 18:30 de enero en Madrid es 17:30 UTC', () => {
    const r = buildNewEventBody(form());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.body.starts_at).toBe('2027-01-12T17:30:00.000Z');
    expect(r.body.ends_at).toBe('2027-01-12T19:00:00.000Z');
  });

  it('en horario de verano el desfase cambia: 18:30 de julio es 16:30 UTC', () => {
    const r = buildNewEventBody(form({ date: { year: 2027, month: 6, day: 6 }, end: null }));
    expect(r.ok && r.body.starts_at).toBe('2027-07-06T16:30:00.000Z');
    expect(r.ok && r.body.ends_at).toBe(null);
  });

  it('es un evento suelto de UN equipo: destino equipo, sin repetición, sin notas', () => {
    const r = buildNewEventBody(form({ location: '  Campo 2 ' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.body.target).toEqual({ kind: 'team', team_id: TEAM });
    expect(r.body.recurrence_rule).toBeNull();
    expect(r.body.all_day).toBe(false);
    expect(r.body.location_name).toBe('Campo 2');
    expect(r.body.location_address).toBeNull();
    expect(r.body.notes).toBeNull();
  });

  it('lo que construye lo acepta el parser del servidor, en los cuatro tipos', () => {
    for (const type of NEW_EVENT_TYPES) {
      const r = buildNewEventBody(form({ type, opponent: 'CD Rival' }));
      expect(r.ok).toBe(true);
      if (r.ok) expect(parseSingleTeamEventInput(r.body).ok).toBe(true);
    }
  });

  it('sin Torneo: los tipos son los del modelo menos el torneo', () => {
    expect([...NEW_EVENT_TYPES].sort()).toEqual(
      EVENT_TYPES.filter((t) => t !== 'tournament').sort(),
    );
  });

  it('el rival solo viaja en partido y amistoso', () => {
    expect(NEW_EVENT_TYPES.filter(typeHasOpponent).sort()).toEqual(['friendly', 'match']);
    const m = buildNewEventBody(form({ type: 'match', opponent: ' CD Rival ' }));
    expect(m.ok && m.body.opponent_name).toBe('CD Rival');
    const t = buildNewEventBody(form({ type: 'training', opponent: 'CD Rival' }));
    expect(t.ok && t.body.opponent_name).toBe(null);
  });

  it('dice qué falta, en orden', () => {
    expect(buildNewEventBody(form({ teamId: null }))).toEqual({
      ok: false,
      error: 'team_required',
    });
    expect(buildNewEventBody(form({ title: '   ' }))).toEqual({
      ok: false,
      error: 'title_required',
    });
    expect(buildNewEventBody(form({ date: null }))).toEqual({ ok: false, error: 'date_required' });
    expect(buildNewEventBody(form({ start: null }))).toEqual({
      ok: false,
      error: 'start_required',
    });
  });

  it('el fin antes del inicio se rechaza; igual al inicio se acepta', () => {
    expect(buildNewEventBody(form({ end: { hour: 18, minute: 0 } }))).toEqual({
      ok: false,
      error: 'end_before_start',
    });
    expect(buildNewEventBody(form({ end: { hour: 18, minute: 30 } })).ok).toBe(true);
  });
});
