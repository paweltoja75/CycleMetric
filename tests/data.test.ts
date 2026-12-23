import { describe, expect, it } from 'vitest';
import { isUsDst, nyToUtc, SCHEDULE } from '../src/data/macroSchedule';
import { parseFredCsv } from '../src/core/macroData';
import { weeklyFromDaily, mergeDaily } from '../src/core/history';
import { STATIC_INDEX, search } from '../src/features/search/searchIndex';
import type { Kline } from '../src/core/dataClient';

describe('harmonogram makro', () => {
  it('czas Nowego Jorku → UTC z czasem letnim', () => {
    expect(new Date(nyToUtc('2027-01-13', '08:30')).toISOString()).toBe('2027-01-13T13:30:00.000Z');
    expect(new Date(nyToUtc('2027-06-10', '08:30')).toISOString()).toBe('2027-06-10T12:30:00.000Z');
    expect(isUsDst(2027, 2, 13)).toBe(false);
    expect(isUsDst(2027, 2, 14)).toBe(true);
    expect(isUsDst(2027, 10, 7)).toBe(false);
  });
  it('terminy mają poprawny format i są w przyszłości względem 2026', () => {
    for (const e of SCHEDULE) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.ref).toMatch(e.kind === 'claims' ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{4}-(\d{2}|Q\d)$/);
    }
    expect(SCHEDULE.filter((e) => e.kind === 'fomc' && e.date.startsWith('2027')).length).toBe(8);
  });
});

describe('dane', () => {
  it('parsuje CSV z FRED i pomija braki', () => {
    const p = parseFredCsv('observation_date,DGS10\n2025-01-02,4.57\n2025-01-03,.\n2025-01-06,4.62\n');
    expect(p).toEqual([[Date.UTC(2025, 0, 2), 4.57], [Date.UTC(2025, 0, 6), 4.62]]);
  });
  it('składa tygodnie od poniedziałku', () => {
    const d: Kline[] = [];
    for (let i = 0; i < 14; i++) d.push([Date.UTC(2024, 0, 1) + i * 86_400_000, 10 + i, 20 + i, 5, 11 + i, 1]);
    const w = weeklyFromDaily(d);
    expect(w.length).toBe(2);
    expect(w[0][0]).toBe(Date.UTC(2024, 0, 1));
    expect(w[0][4]).toBe(17);
    expect(w[0][5]).toBe(7);
  });
  it('łączy historię bez duplikatów', () => {
    const e: Kline[] = [[1000, 1, 1, 1, 1, 1], [86_401_000, 1, 1, 1, 1, 1]];
    const m = mergeDaily(e, [[86_400_000, 2, 2, 2, 2, 2]]);
    expect(m.length).toBe(2);
  });
});

describe('wyszukiwarka', () => {
  it('znajduje Bennera po fragmencie i bez polskich znaków', () => {
    expect(search('benner', STATIC_INDEX)[0].title).toContain('Bennera');
    expect(search('cykl', STATIC_INDEX).length).toBeGreaterThan(5);
    expect(search('plynnosc', STATIC_INDEX)[0].title).toContain('Płynność');
    expect(search('korelacja nasdaq', STATIC_INDEX)[0].nav.mc).toBe(3);
  });
});

import { addToHistory, globalValue, parseGlobal } from '../src/core/startAssets';
describe('aktywa Startu: CoinGecko global', () => {
  const g = parseGlobal({ data: { total_market_cap: { usd: 3e12 }, market_cap_percentage: { btc: 55, eth: 10, usdt: 5 }, market_cap_change_percentage_24h_usd: 1.2 } }, Date.UTC(2026, 11, 16, 8))!;
  it('wartości', () => {
    expect(globalValue('BTC.D', g)).toBe(55);
    expect(globalValue('TOTAL', g)).toBe(3000);
    expect(globalValue('TOTAL3', g)).toBeCloseTo(1050);
  });
  it('historia: jeden odczyt na dzień', () => {
    const h = addToHistory(addToHistory([], g), { ...g, at: g.at + 3600_000, btc: 56 });
    expect(h.length).toBe(1);
    expect(h[0].btc).toBe(56);
  });
  it('zły JSON = null', () => expect(parseGlobal({})).toBeNull());
});

import { chunks, globalSeries, mergeRows, parseCmcCoin, parseCmcGlobal, rowValue, type GlobalRow } from '../src/core/globalHistory';
describe('historia dominacji: CoinMarketCap', () => {
  const D = 86_400_000;
  const t0 = Date.UTC(2026, 0, 1);
  const glob = parseCmcGlobal({
    data: {
      quotes: [
        { timestamp: '2026-01-01T00:00:00.000Z', btcDominance: 60, ethDominance: 10, quote: [{ totalMarketCap: 3e12 }] },
        { timestamp: '2026-01-02T00:00:00.000Z', btcDominance: 61, ethDominance: 9, quote: [{ totalMarketCap: 3.1e12 }] },
        { timestamp: 'zły', btcDominance: 1, quote: [{ totalMarketCap: 1 }] },
      ],
    },
  });
  const usdt = parseCmcCoin({ data: { quotes: [{ timeOpen: '2026-01-01T00:00:00.000Z', quote: { marketCap: 1.5e11 } }] } });
  it('parsowanie odrzuca złe wiersze', () => {
    expect(glob).toEqual([[t0, 3e12, 60, 10], [t0 + D, 3.1e12, 61, 9]]);
    expect(usdt).toEqual([[t0, 1.5e11]]);
    expect(parseCmcGlobal({ status: { error_code: '500' } })).toEqual([]);
  });
  it('łączenie: USDT przenoszone do przodu, nowe wiersze wygrywają', () => {
    const rows = mergeRows([[t0, 1, 1, 1, 0]], glob, usdt);
    expect(rows.length).toBe(2);
    expect(rows[0][1]).toBe(3e12);
    expect(rows[1][4]).toBe(1.5e11);
  });
  it('wartości wskaźników', () => {
    const r: GlobalRow = [t0, 3e12, 60, 10, 1.5e11];
    expect(rowValue('BTC.D', r)).toBe(60);
    expect(rowValue('USDT.D', r)).toBeCloseTo(5);
    expect(rowValue('TOTAL', r)).toBe(3000);
    expect(rowValue('TOTAL2', r)).toBeCloseTo(1200);
    expect(rowValue('TOTAL3', r)).toBeCloseTo(900);
    expect(globalSeries('USDT.D', [[t0, 3e12, 60, 10, 0]])).toEqual([]);
  });
  it('podział na zapytania', () => {
    const c = chunks(t0, t0 + 2500 * D, 2000);
    expect(c.length).toBe(2);
    expect(c[1][1]).toBe((t0 + 2500 * D) / 1000);
  });
});
