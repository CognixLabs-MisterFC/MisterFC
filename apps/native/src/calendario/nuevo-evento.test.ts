import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Punto 1 — cableado de «Nuevo evento» en la app. Decisiones de Jose, 19-12-2026:
 * «Empieza por el calendario del cuerpo técnico … el director también crea eventos»
 * y «(a), el selector nativo. Teclear fechas en el móvil da errores». La app no tiene
 * tests de render: se lee el CÓDIGO FUENTE sin comentarios.
 */

const APP = join(__dirname, '..', '..');
const sinComentarios = (src: string) => src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const leer = (ruta: string) => sinComentarios(readFileSync(join(APP, ruta), 'utf8'));

describe('Nuevo evento: botones y rutas', () => {
  it('el calendario del cuerpo técnico lleva el botón a su ruta', () => {
    expect(leer('app/staff/calendario.tsx')).toMatch(/newEventHref="\/staff\/evento-nuevo"/);
    expect(leer('app/staff/evento-nuevo.tsx')).toMatch(/<NuevoEventoScreen area="staff" \/>/);
  });

  it('el de dirección también (Próximos eventos)', () => {
    expect(leer('app/direction/calendario-proximos.tsx')).toMatch(
      /<NewEventButton href="\/direction\/evento-nuevo"/,
    );
    expect(leer('app/direction/evento-nuevo.tsx')).toMatch(
      /<NuevoEventoScreen area="direction" \/>/,
    );
  });

  it('la familia NO lo tiene: el botón solo sale si le pasan la ruta', () => {
    expect(leer('app/family/calendario.tsx')).not.toMatch(/newEventHref|NewEventButton/);
    expect(leer('src/screens/family/calendario-shell.tsx')).toMatch(
      /\{newEventHref \? \(\s*<View className="ml-auto">\s*<NewEventButton href=\{newEventHref\}/,
    );
  });
});

describe('Nuevo evento: la pantalla', () => {
  const src = leer('src/calendario/nuevo-evento.tsx');

  it('cada área elige entre SUS equipos: staff los suyos, dirección los del club', () => {
    expect(src).toMatch(/if \(area === 'direction'\) return getClubTeamsFromClient\(sb, clubId\);/);
    expect(src).toMatch(/return getStaffTeamsFromClient\(sb, \{ membershipId, clubId \}/);
  });

  it('con un solo equipo, va ya puesto', () => {
    expect(src).toMatch(/pickedTeam \?\? \(teams\.length === 1 \? teams\[0\]!\.teamId : null\)/);
  });

  it('fecha y horas con el selector NATIVO; ningún campo de texto para ellas', () => {
    expect(src).toMatch(/from '@react-native-community\/datetimepicker'/);
    expect(src).toMatch(/DateTimePickerAndroid\.open\(/);
    expect(src).toMatch(/<RNDateTimePicker/);
    const inputs = src.match(/<TextInput[\s\S]*?\/>/g) ?? [];
    expect(inputs.length).toBe(3);
    for (const i of inputs) expect(i).toMatch(/onChangeText=\{set(Title|Location|Opponent)\}/);
  });

  it('envía lo que construye core al endpoint, y refresca los calendarios al acabar', () => {
    expect(src).toMatch(/const built = buildNewEventBody\(/);
    expect(src).toMatch(/callServerEndpoint\('\/api\/events\/create', \{ body: built\.body \}\)/);
    const ok = src.indexOf("void invalidateAfterWrite('createEvent')");
    expect(ok).toBeGreaterThan(src.indexOf('if (!r.ok) {'));
  });

  it('sin red no se envía (write-guard) y el botón sale apagado', () => {
    expect(src).toMatch(/if \(!online \|\| busy\) return;/);
    expect(src).toMatch(/disabled=\{!online \|\| busy\}/);
  });

  it('el rival solo se pide en partido y amistoso', () => {
    expect(src).toMatch(/\{typeHasOpponent\(type\) \? \(/);
  });

  it('un entreno en festivo que queda pendiente se avisa a quien lo crea', () => {
    expect(src).toMatch(
      /if \(j\.approvalStatus === 'pending'\) \{\s*Alert\.alert\(t\('calendario\.app_new\.created'\), t\('calendario\.approval\.pending_note'\)\);/,
    );
  });
});
