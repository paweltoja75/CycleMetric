import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { suggestionsBySection } from './cowenFeed';
import { parseResearch } from './researchFeed';
import { researchCard } from '../features/cowen/researchView';

describe('badania: przyczyny zależności', () => {
  it('czyta feed i odrzuca zepsute wpisy, prace i stany', () => {
    const [r, ...rest] = parseResearch({ badania: [{ id: 'b-1', title: 'T', date: '2026-12-26', przyczyny: [{ n: 'P', m: 'm', stan: 'pewne', prace: [{ t: 'A', wynik: 'w', url: 'javascript:alert(1)' }, { t: 'B', wynik: 'w', url: 'https://doi.org/1' }] }, null] }, { id: 1 }, null] });
    expect(rest).toHaveLength(0);
    expect(r).toMatchObject({ kind: 'bad', rodzaj: 'zal', nowe: [] });
    expect(r.przyczyny).toHaveLength(1);
    expect(r.przyczyny[0].stan).toBe('brak');
    expect(r.przyczyny[0].prace.map((p) => p.t)).toEqual(['B']);
    expect(parseResearch({})).toEqual([]);
  });
  it('nie wpuszcza HTML z prac i modeli', () => {
    const [r] = parseResearch({ badania: [{ id: 'b', title: '<img src=x>', date: '2026-12-26', przyczyny: [{ n: '<b>x', m: '<i>', prace: [{ t: '<script>', wynik: '<u>', cytat: '<s>', url: 'https://a/"onclick="x' }] }] }] });
    expect(researchCard(r)).not.toMatch(/<(img|script|i>|u>|s>)|"onclick/);
  });
  it('feed z repo daje się pokazać, a sugestie trafiają na wspólną listę', () => {
    for (const r of parseResearch(JSON.parse(readFileSync('docs/badania/feed.json', 'utf8')))) expect(researchCard(r)).toContain('card cw');
    const items = parseResearch({ badania: [{ id: 'b', title: 'T', date: '2026-12-26', sekcje: [{ sekcja: 'Cykle', sugestia: 'Dodaj serię' }] }] });
    expect(suggestionsBySection(items)[0][1][0].text).toBe('Dodaj serię');
  });
});
