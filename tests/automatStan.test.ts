import { describe, expect, it } from 'vitest';
import { suggKey } from '../src/core/cowenFeed';
import { automatInfo, automatProblemy, dostawcyText, parseStan, parseWybor, type AutomatStan, type Petla } from '../src/core/automatStan';

const now = Date.UTC(2026, 11, 24, 12);
const iso = (h: number): string => new Date(now - h * 3600_000).toISOString();
const st = (petla: Petla, odH: number, atH = 1): AutomatStan => ({ at: iso(atH), petla, od: iso(odH), kolejka: 3, dostawcy: { gemini: { stan: 'platne' }, groq: { stan: 'ok' }, obcy: { stan: 'ok' } } });

describe('sugestie wybrane przez automat', () => {
  it('klucz jest taki sam jak w scripts/automat/wybor.py', () => {
    expect([suggKey('a1', 'Dodać linię MVRV'), suggKey('a1', 'ż📍 x')]).toEqual(['a1:1e4ly49', 'a1:ta1asl']);
  });
  it('bierze tylko przyjęte, z numerem zgłoszenia', () => {
    expect(parseWybor({ a: { kiedy: 'x', nr: 5 }, b: { kiedy: 'x' }, c: null, d: { nr: '7' } })).toEqual({ a: 5 });
    expect(parseWybor(null)).toEqual({});
  });
});

describe('stan automatu sugestii', () => {
  it('odrzuca uszkodzony plik', () => {
    expect(parseStan(null)).toBeNull();
    expect(parseStan({ petla: 'x', at: iso(1), od: iso(1) })).toBeNull();
    expect(parseStan(st('dziala', 1))?.kolejka).toBe(3);
  });
  it('brak darmowego dostępu trafia na Start dopiero po dobie', () => {
    expect(automatInfo(st('platne', 2), now)).toMatchObject({ cls: 'er', alert: null });
    expect(automatInfo(st('platne', 30), now).alert).toContain('płatna wersja');
  });
  it('zużyty limit to zwykłe czekanie, alarm po 3 dniach', () => {
    expect(automatInfo(st('czeka', 20), now)).toMatchObject({ cls: 'wa', alert: null });
    expect(automatInfo(st('czeka', 80), now).alert).not.toBeNull();
  });
  it('działa, a cisza automatu jest zgłaszana', () => {
    expect(automatInfo(st('dziala', 500), now)).toMatchObject({ cls: 'ok', alert: null });
    expect(automatInfo(st('dziala', 500, 100), now).alert).not.toBeNull();
  });
  it('raport o problemach jest tylko wtedy, gdy jest problem', () => {
    const ok: AutomatStan = { ...st('dziala', 5), dostawcy: { gemini: { stan: 'limit', od: iso(9) }, openrouter: { stan: 'ok' }, nvidia: { stan: 'brak' }, groq: { stan: 'przeciazony', od: iso(1) } }, proby: [true, true, false, true] };
    expect(automatProblemy(ok, now)).toEqual([]);
    const z = { model: 'x', z: 20, na: 10, kiedy: iso(24) };
    expect(automatProblemy({ ...ok, dostawcy: { gemini: { stan: 'ok', zmniejszono: z }, openrouter: { stan: 'platne' }, groq: { stan: 'przeciazony', od: iso(7) } }, proby: [false, true, false, true] }, now)).toHaveLength(4);
    expect(automatProblemy({ ...ok, dostawcy: { gemini: { stan: 'ok', zmniejszono: { ...z, kiedy: iso(200) } } } }, now)).toEqual([]);
    expect(automatProblemy(st('czeka', 2), now)[0]).toContain('limit');
  });
  it('nazywa dostawców', () => {
    expect(dostawcyText(st('platne', 1))).toEqual([['Gemini', 'tylko płatny'], ['Groq', 'działa']]);
  });
});
