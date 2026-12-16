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
      expect(e.ref).toMatch(/^\d{4}-(\d{2}|Q\d)$/);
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
