import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { moodSeries, moodWord, oddsLine, parseOdds, type Odds } from '../src/core/cowenOdds';
import { oddsHtml, verdict, videoAt } from '../src/features/brief/oddsView';

const g = { n: 'do 50%', ile: 4, mowil: 0.4, trafione: 0.25, rynek: 0.3 };
const q = { cytat: '<b>likely</b>', vid: 'abc', tytul: 'Tytuł', czas: '02:05' };
const odds: Odds = {
  dzien: '2027-01-01', odcinki: 12, od: '2026-06-01', prognozy: 30,
  nastroj: { tygodnie: -40, cykl: 30, bylo: { tygodnie: -60, cykl: 30 }, linia: [['2026-12-01', -50, null], ['2026-12-08', -45, 20], ['2026-12-15', -42, 25], ['2026-12-22', -40, 30]] },
  scenariusze: [{ ...q, k: 'btc_nizszy_dolek', n: 'BTC zejdzie niżej', p: 0.42, bylo: 0.6, odc: 5, ost: '2026-12-28', tak: 3, nie: 2, strona: 'nie', linia: [['2026-12-01', 0.6], ['2026-12-08', 0.5], ['2026-12-15', 0.42]] }],
  otwarte: [{ ...q, co: 'BTC poniżej 40 tys.', a: 'btc', typ: 'dotknie_nizej', prog: 40000, od: '2026-12-28', do: '2027-03-31', pub: '2026-12-28', slowa: 0.45, liczba: false, strona2: false, p: 0.3, cowen: 0.4, rynek: 0.2, razy: 3 }],
  rozliczone: [{ ...q, co: 'Dolar 107', a: 'dxy', typ: 'dotknie_wyzej', prog: 106, od: '2026-10-01', do: '2026-12-31', pub: '2026-10-01', slowa: 0.73, liczba: false, strona2: false, rynek: 0.3, wynik: 1, kiedy: '2026-12-20' }],
  ocena: { n: 20, wszystkie: 31, trafione: 0.6, mowil: 0.7, waga: 0.55, brier: { slowa: 0.24, kal: 0.22, rynek: 0.25, razem: 0.2 }, grupy: [g], tytul: [], aktywa: [] },
  wzorce: [{ k: 'x', n: 'Słabość w IV kwartale', tak: [2014, 2018, 2022], nie: [], p: 0.8 }], analogie: [{ rok: 2018, udzial: 0.7 }],
  zmieni: [{ vid: 'abc', tytul: 'T', data: '2026-12-28', co: 'Dwa tygodnie nad 50W' }], lekcje: [{ vid: 'abc', tytul: 'T', data: '2026-12-31', co: 'Niższe szczyty', wynik: 'chybione', lekcja: 'Więcej elastyczności' }],
  typy: { abc: { typ: 'druga_strona', dlaczego: 'sam to mówi', pewnosc: 50 } },
};

describe('Szanse według Cowena', () => {
  it('niepełny feed odrzuca w całości', () => {
    expect(parseOdds(null)).toBeNull();
    expect(parseOdds({ ...odds, wzorce: undefined })).toBeNull();
    expect(parseOdds(JSON.parse(JSON.stringify(odds)))?.scenariusze.length).toBe(1);
  });
  it('plik w repo pasuje do aplikacji', () => {
    const f = new URL('../docs/cowen/prognozy.json', import.meta.url);
    if (!existsSync(f)) return;
    const o = parseOdds(JSON.parse(readFileSync(f, 'utf8')));
    expect(o).not.toBeNull();
    for (const t of ['szanse', 'prognozy', 'trafnosc', 'wzorce'] as const) expect(oddsHtml(o, t)).not.toMatch(/NaN|undefined|Infinity|Invalid Date/);
    expect(JSON.stringify(o).length).toBeLessThan(120_000);
  });
  it('cztery widoki bez pustych wartości i z unieszkodliwionym tekstem', () => {
    for (const t of ['szanse', 'prognozy', 'trafnosc', 'wzorce'] as const) {
      const h = oddsHtml(odds, t);
      expect(h).not.toMatch(/NaN|undefined|Invalid Date/);
      expect(h).not.toContain('<b>likely</b>');
    }
    expect(oddsHtml(odds, 'szanse')).toContain('↓ 18 pkt od 30 dni');
    expect(oddsHtml(odds, 'prognozy')).toContain('Cowen 40%, rynek 20%');
    expect(oddsHtml(odds, 'trafnosc')).toContain('✗ chybione');
    expect(oddsHtml(odds, 'wzorce')).toContain('2014, 2018, 2022');
    expect(oddsHtml(null)).toContain('jeszcze nie policzył');
  });
  it('werdykt jest ostrożny', () => {
    expect(verdict(odds.ocena)).toContain('20% mniejszy');
    expect(verdict({ ...odds.ocena, n: 8 })).toContain('Za wcześnie');
    expect(verdict({ ...odds.ocena, brier: { ...odds.ocena.brier, razem: 0.3 } })).toContain('sam rynek przewiduje lepiej');
  });
  it('pomocnicze', () => {
    expect(videoAt('abc', '02:05')).toBe('https://youtu.be/abc?t=125');
    expect(videoAt('abc', 'x')).toBe('https://youtu.be/abc');
    expect([moodWord(-80), moodWord(0), moodWord(20)]).toEqual(['mocno bessa', 'pół na pół', 'raczej hossa']);
    expect(oddsLine(odds)).toBe('Cowen: najbliższe tygodnie raczej bessa; cały cykl raczej hossa; BTC zejdzie niżej: 42%.');
    expect(moodSeries('cykl', odds).length).toBe(3);
  });
});
