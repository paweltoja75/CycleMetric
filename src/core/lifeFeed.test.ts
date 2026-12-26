import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lifeSpeech, lines, parseLife } from './lifeFeed';
import { chunks } from './speech';
import { lifeHtml } from '../features/start/lifeView';

const raw = { updated: '2026-12-26T05:00:00Z', modele: ['m'], osoby: [{ id: 'smith', kraj: 'USA', imie: 'Pan Smith', kto: '<b>x', tematy: [{ id: 'a', t: 'Zakupy', jak: 'cos', fakty: ['Mleko: drożej o 3% (listopad 2026)', 'Jajka: taniej', 'Kawa: tyle samo'] }, { id: 'b', t: 'Pusty', fakty: [] }] }, null], bitcoin: { fakty: [] } };

describe('dane z życia', () => {
  it('bez tekstu AI pokazuje fakty i odrzuca puste tematy', () => {
    const l = parseLife(raw)!;
    expect(l.osoby).toHaveLength(1);
    expect(l.osoby[0].tematy.map((t) => [t.id, t.jak])).toEqual([['a', 'podobnie']]);
    expect(lines(l.osoby[0].tematy[0])).toBe('Mleko: drożej o 3% (listopad 2026). Jajka: taniej.');
    expect(lifeSpeech(l, 'smith')).toBe('Pan Smith, Stany Zjednoczone. Zakupy. Mleko: drożej o 3 procent. Jajka: taniej.');
    expect(lifeHtml(l)).not.toContain('<b>x');
    expect(parseLife({})).toBeNull();
  });
  it('plik z repo daje się pokazać i przeczytać', () => {
    const l = parseLife(JSON.parse(readFileSync('docs/zycie/feed.json', 'utf8')))!;
    expect(lifeHtml(l)).toContain('Pan Smith');
    expect(lifeSpeech(l).length).toBeGreaterThan(200);
  });
  it('długi tekst dzieli po zdaniach i nic nie gubi', () => {
    const t = Array.from({ length: 80 }, (_, i) => `Zdanie numer ${i}.`).join(' ');
    const c = chunks(t);
    expect(c.length).toBeGreaterThan(1);
    expect(Math.max(...c.map((x) => x.length))).toBeLessThanOrEqual(600);
    expect(c.join(' ')).toBe(t);
  });
});
