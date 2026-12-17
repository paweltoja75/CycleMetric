import { describe, expect, it } from 'vitest';
import { morningLines, morningSpeech, whenWords, riskZone } from '../src/math/morning';
import { aggregateOptions, isQuarterly, maxPain, mergePts, parseDvol, parseInstrument } from '../src/core/deribit';
import { realizedVol, percentileNow } from '../src/math/vol';
import { altIndexSeries, coinRisk, pickAlts, vsBtc, bleeds } from '../src/math/altseason';
import { closePos, newReplay, openPos, startIndex, stepReplay, totalPnl, atEnd } from '../src/math/barReplay';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 17, 7);

describe('Rano w 30 s', () => {
  const base = { now: T0, price: 87450.4, chg24: 2.13, risk: 0.42, riskPrev: 0.4, sum: 0.38, fng: 30, dca: { side: 'buy' as const, band: 2, usd: 200 }, tide: 'Przypływ sprzyja, BTC tani', event: { short: 'CPI', t: T0 + 2 * DAY }, dvol: 44.6, alt: 18 };
  it('składa zdania tylko z dostępnych danych', () => {
    const l = morningLines(base);
    expect(l[0]).toBe('Bitcoin kosztuje 87\u00a0450 dolarów, plus 2,1 procent w dobę.');
    expect(l[1]).toContain('Ryzyko cyklu 0,42, neutralnie, plus 0,02 od wczoraj. Ryzyko łączne 0,38.');
    expect(l.some((x) => x.includes('Strach i chciwość: 30, strach.'))).toBe(true);
    expect(l.some((x) => x.includes('kup 2 razy, czyli 200 dolarów'))).toBe(true);
    expect(l.some((x) => x.startsWith('Najbliżej z makro: CPI w '))).toBe(true);
    expect(l.some((x) => x.includes('sezon bitcoina'))).toBe(true);
    const none = morningLines({ ...base, price: null, risk: null, fng: null, dca: null, tide: null, event: null, dvol: null, alt: null });
    expect(none).toEqual([]);
    expect(morningSpeech(none, T0)).toContain('Brak danych');
  });
  it('angielski i słowa czasu', () => {
    const l = morningLines(base, 'en');
    expect(l[0]).toBe('Bitcoin is at 87,450 dollars, up 2.1 percent in 24 hours.');
    expect(whenWords(T0 + 3600_000, T0)).toMatch(/^dziś o/);
    expect(whenWords(T0 + DAY, T0)).toMatch(/^jutro o/);
    expect(riskZone(0.1)).toBe('głęboka akumulacja');
    expect(morningSpeech(l, T0, 'en')).toMatch(/not investment advice\.$/);
  });
  it('pomija wydarzenie dalej niż za tydzień', () => {
    expect(morningLines({ ...base, event: { short: 'FOMC', t: T0 + 9 * DAY } }).some((x) => x.includes('FOMC'))).toBe(false);
  });
});

describe('Deribit', () => {
  it('DVOL: zamknięcia, skala w % i łączenie paczek', () => {
    const j = { result: { data: [[Date.UTC(2026, 0, 1), 50, 52, 48, 51], [Date.UTC(2026, 0, 2), 51, 53, 49, 47.5]], continuation: 123 } };
    const r = parseDvol(j);
    expect(r.pts).toEqual([[Date.UTC(2026, 0, 1), 51], [Date.UTC(2026, 0, 2), 47.5]]);
    expect(r.continuation).toBe(123);
    expect(parseDvol({ result: { data: [[1, 0.5, 0.5, 0.5, 0.45]] } }).pts[0][1]).toBeCloseTo(45);
    expect(parseDvol({}).pts).toEqual([]);
    expect(mergePts([[DAY * 2, 1]], [[DAY * 2 + 5, 2], [DAY, 3]])).toEqual([[DAY, 3], [DAY * 2, 2]]);
  });
  it('nazwy instrumentów i kwartalne', () => {
    expect(parseInstrument('BTC-27MAR26-100000-C')).toEqual({ exp: Date.UTC(2026, 2, 27, 8), strike: 100000, type: 'C' });
    expect(parseInstrument('BTC-5JAN27-80000-P')?.exp).toBe(Date.UTC(2027, 0, 5, 8));
    expect(parseInstrument('BTC-PERPETUAL')).toBeNull();
    expect(isQuarterly(Date.UTC(2026, 2, 27, 8))).toBe(true);
    expect(isQuarterly(Date.UTC(2026, 2, 20, 8))).toBe(false);
    expect(isQuarterly(Date.UTC(2026, 11, 25, 8))).toBe(true);
  });
  it('max pain i agregacja po dacie', () => {
    const rows = [
      { strike: 90, type: 'C' as const, oi: 10 },
      { strike: 100, type: 'C' as const, oi: 10 },
      { strike: 100, type: 'P' as const, oi: 10 },
      { strike: 110, type: 'P' as const, oi: 10 },
    ];
    expect(maxPain(rows)).toBe(100);
    const now = Date.UTC(2026, 11, 17);
    const j = { result: [
      { instrument_name: 'BTC-25DEC26-90000-C', open_interest: 100, underlying_price: 88000, estimated_delivery_price: 87900 },
      { instrument_name: 'BTC-25DEC26-80000-P', open_interest: 50, underlying_price: 88000, estimated_delivery_price: 87900 },
      { instrument_name: 'BTC-18DEC26-85000-P', open_interest: 10, underlying_price: 87950, estimated_delivery_price: 87900 },
      { instrument_name: 'BTC-1DEC26-85000-P', open_interest: 10, underlying_price: 1, estimated_delivery_price: 1 },
    ] };
    const a = aggregateOptions(j, now);
    expect(a.expiries.map((e) => new Date(e.exp).getUTCDate())).toEqual([18, 25]);
    const d = a.expiries[1];
    expect(d.callOi).toBe(100);
    expect(d.putOi).toBe(50);
    expect(d.pcr).toBeCloseTo(0.5);
    expect(d.notional).toBeCloseTo(150 * 87900);
    expect(d.quarterly).toBe(true);
    expect(a.index).toBe(87900);
  });
});

describe('Zmienność', () => {
  it('stała cena = 0, naprzemienne ±1% ≈ 19% rocznie', () => {
    const flat: Point[] = Array.from({ length: 40 }, (_, i) => [i * DAY, 100]);
    expect(realizedVol(flat, 30).at(-1)![1]).toBeCloseTo(0);
    const zig: Point[] = Array.from({ length: 61 }, (_, i) => [i * DAY, i % 2 ? 101 : 100]);
    const v = realizedVol(zig, 30).at(-1)![1];
    expect(v).toBeGreaterThan(18);
    expect(v).toBeLessThan(20);
    expect(realizedVol(zig, 30).at(-1)![0]).toBe(60 * DAY);
    expect(percentileNow(Array.from({ length: 30 }, (_, i) => [i, i] as Point))).toBe(100);
  });
});

describe('Altcoiny', () => {
  const mk = (n: number, f: (i: number) => number, t0 = 0): Point[] => Array.from({ length: n }, (_, i) => [t0 + i * DAY, f(i)]);
  it('indeks sezonu altów', () => {
    const btc = mk(200, (i) => 100 * Math.pow(1.001, i));
    const win = Array.from({ length: 8 }, () => mk(200, (i) => 10 * Math.pow(1.003, i)));
    const lose = Array.from({ length: 4 }, () => mk(200, (i) => 10 * Math.pow(0.999, i)));
    const s = altIndexSeries(btc, [...win, ...lose], 90, 365);
    expect(s.length).toBe(110);
    expect(s.at(-1)![1]).toBeCloseTo((8 / 12) * 100);
    expect(altIndexSeries(btc, win.slice(0, 5)).length).toBe(0);
  });
  it('ryzyko monety bez zaglądania w przyszłość', () => {
    const w: Point[] = Array.from({ length: 150 }, (_, i) => [i * 7 * DAY, 10 + i]);
    const r = coinRisk(w);
    expect(r.length).toBe(150 - 52 - 26);
    r.forEach(([, v]) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); });
    expect(coinRisk(w.slice(0, 70))).toEqual([]);
  });
  it('siła względem BTC i krwawienie', () => {
    const btc = mk(400, (i) => 100 * Math.pow(1.002, i));
    const coin = mk(400, () => 5);
    const v = vsBtc(coin, btc, 90)!;
    expect(v).toBeCloseTo((1 / Math.pow(1.002, 90) - 1) * 100, 5);
    expect(bleeds(-5, -20)).toBe(true);
    expect(bleeds(5, -20)).toBe(false);
    expect(bleeds(null, -1)).toBeNull();
  });
  it('wybór altów bez stablecoinów i tokenów opakowanych', () => {
    const rows = [
      { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin' },
      { id: 'ethereum', symbol: 'eth', name: 'Ethereum' },
      { id: 'tether', symbol: 'usdt', name: 'Tether' },
      { id: 'staked-ether', symbol: 'steth', name: 'Lido Staked Ether' },
      { id: 'wrapped-bitcoin', symbol: 'wbtc', name: 'Wrapped Bitcoin' },
      { id: 'ethena-usde', symbol: 'usde', name: 'Ethena USDe' },
      { id: 'solana', symbol: 'sol', name: 'Solana' },
      { id: 'pax-gold', symbol: 'paxg', name: 'PAX Gold' },
      { id: 'world-liberty-usd', symbol: 'usd1', name: 'USD1' },
    ];
    expect(pickAlts(rows).map((r) => r.symbol)).toEqual(['eth', 'sol']);
  });
});

describe('Replay świeca po świecy', () => {
  it('start, kroki i granice', () => {
    const times = Array.from({ length: 100 }, (_, i) => i * DAY);
    expect(startIndex(times, 50.5 * DAY)).toBe(50);
    expect(startIndex(times, 0)).toBe(20);
    expect(startIndex(times, 1e15)).toBe(98);
    let s = newReplay(50, 99);
    s = stepReplay(s, 3);
    expect(s.k).toBe(53);
    s = stepReplay(s, -10);
    expect(s.k).toBe(50);
    s = stepReplay(s, 100);
    expect(atEnd(s)).toBe(true);
  });
  it('ćwiczebne pozycje', () => {
    let s = newReplay(10, 20);
    s = openPos(s, 'long', 100);
    s = openPos(s, 'short', 1);
    expect(s.pos?.side).toBe('long');
    s = closePos(s, 110);
    s = openPos(s, 'short', 110);
    s = closePos(s, 99);
    expect(s.trades[0]).toBeCloseTo(10);
    expect(s.trades[1]).toBeCloseTo((110 / 99 - 1) * 100);
    expect(totalPnl([10, 10])).toBeCloseTo(21);
  });
});
