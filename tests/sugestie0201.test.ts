import { describe, expect, it } from 'vitest';
import { advanceDecline, afterYears, apathyGauge, bookDepth, creditStrain, cvd, difficultyState, flatYears, growthByTerm, hikePaths, holidayRows, loanBreadth, logBands, medianPath, monthAverages, outflowAlarm, parseCot, perpShare, realRateGap, realSeries, strainScore, summerRows, taxPressure, usTaxDates, volumeRank, yoyDiff, zSeries } from '../src/math/signals0201';
import { parseAppRank, parseDataCenters, parseFlow, parseHyper } from '../src/core/extraFeeds';
import { parseDifficulty } from '../src/core/chainExtra';
import { yahooSpan } from '../src/core/equityData';
import { parseOkxLs } from '../src/features/sentiment/leverageView';
import { dexGap } from '../src/features/sentiment/flowHtml';
import { basisXmas } from '../src/features/risk/etfExtra';
import { billGap } from '../src/features/macro/liquidityView';
import { evenHtml } from '../src/features/risk/costBasisView';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000, U = (y: number, m: number, d = 1): number => Date.UTC(y, m - 1, d);
const days = (a: number, n: number, f: (i: number) => number): Point[] => Array.from({ length: n }, (_, i) => [a + i * DAY, f(i)]);

describe('kredyt i odchylenia', () => {
  it('zSeries: ostatni punkt liczony razem z oknem', () => {
    const z = zSeries([[0, 1], [1, 1], [2, 1], [3, 5]], 4);
    expect(z).toHaveLength(1);
    expect(z[0][1]).toBeCloseTo(1.732, 2); // śr. 2, σ = √3
    expect(zSeries([[0, 1], [1, 1]], 2)).toEqual([]); // stała seria nie ma odchylenia
  });
  it('strainScore i creditStrain: tylko słabość daje napięcie, brak danych pomija parę', () => {
    expect(strainScore(1)).toBe(0); expect(strainScore(-1.5)).toBe(0.5); expect(strainScore(-4)).toBe(1);
    const b = days(0, 300, () => 10), a = days(0, 300, (i) => (i === 299 ? 5 : 10 + (i % 2)));
    const c = creditStrain([{ id: 'a', name: 'A', a, b }, { id: 'x', name: 'X', a: [], b }])!;
    expect(c.parts).toHaveLength(1); expect(c.parts[0].z).toBeLessThan(-3); expect(c.score).toBe(1);
  });
  it('loanBreadth liczy sektory od 5 punktów', () => {
    const g: Record<string, Point[]> = { DRTSCILM: [[0, 1], [1, 10]], DRTSCIS: [[1, 4]] };
    expect(loanBreadth((id) => g[id])).toMatchObject({ tight: 1, rows: [{ now: 10, prev: 1 }, { now: 4, prev: null }] });
    expect(loanBreadth(() => undefined)).toBeNull();
  });
  it('logBands: pasy symetryczne w logarytmie', () => {
    const b = logBands([[0, 1], [1, 4], [2, 1], [3, 4]], 2)!;
    expect(b.mid.at(-1)![1]).toBeCloseTo(2); expect(b.hi1.at(-1)![1]).toBeCloseTo(4); expect(b.lo1.at(-1)![1]).toBeCloseTo(1); expect(b.z).toBeCloseTo(1);
  });
});

describe('konsument i Fed', () => {
  it('growthByTerm: rok kadencji i tylko pełne lata', () => {
    const r = growthByTerm([[U(2022, 10), 100], [U(2023, 10), 103], [U(2024, 10), 106.09], [U(2025, 7), 200]]);
    expect(r.map((x) => [x.year, x.term, +x.g.toFixed(2)])).toEqual([[2023, 3, 3], [2024, 4, 3]]);
  });
  it('yoyDiff i realRateGap', () => {
    expect(yoyDiff([[U(2024, 1), 10], [U(2025, 1), 10.5]])).toEqual([[U(2025, 1), 0.5]]);
    expect(realRateGap(4, 3, 3)).toEqual({ real: 1, neutral: 1, gap: 0 });
    expect(realRateGap(4, null, 3)).toBeNull();
  });
  it('hikePaths: dzień 0 = dzień decyzji, każda podwyżka osobno, obniżki pominięte', () => {
    const t = U(2022, 9, 21), rate: Point[] = [[U(2022, 9, 1), 2.5], [t + DAY, 3.25], [U(2022, 11, 3), 4], [U(2022, 12, 1), 3.75]];
    const h = hikePaths(rate, days(U(2022, 9, 1), 200, (i) => 100 + i), [], [[U(2022, 8, 1), -0.5], [t, -0.2]]);
    expect(h).toHaveLength(2);
    expect(h[0].t).toBe(t); expect(h[0].pts[0]).toEqual([0, 1]); expect(h[0].pts).toHaveLength(91);
    expect(h[0]).toMatchObject({ term: 2, month: 8, unsure: null }); expect(h[0].steep).toBeCloseTo(0.3);
    expect(medianPath(h.map((x) => x.pts))).toEqual([]); // dwie ścieżki to za mało
    expect(medianPath([h[0].pts, h[0].pts, h[0].pts])[0]).toEqual([0, 1]);
  });
  it('billGap zaczyna się dopiero z pierwszą stopą', () => {
    expect(billGap([[0, 5], [10, 4]], [[5, 3.75]])).toEqual([[10, 0.25]]);
  });
});

describe('podatki', () => {
  it('taxPressure: udział dni droższych niż 1 XII, niepełny styczeń pusty', () => {
    const c = days(U(2022, 1), 400, (i) => (i < 167 ? 200 : 100));
    const r = taxPressure(c, U(2023, 1, 20));
    expect(r).toHaveLength(1);
    expect(r[0].share).toBeCloseTo((167 / 334) * 100, 5); expect(r[0].dec).toBe(0); expect(r[0].jan).toBeNull(); expect(r[0].term).toBe(2);
  });
  it('usTaxDates: weekend przechodzi na poniedziałek', () => {
    expect(usTaxDates(U(2028, 1, 1), 2).map((t) => new Date(t).toISOString().slice(0, 10))).toEqual(['2028-01-17', '2028-04-17']); // 15 I 2028 i 15 IV 2028 to soboty
  });
});

describe('utracona dekada', () => {
  it('ceny realne, lata w miejscu i zmiana po n latach', () => {
    const cpi: Point[] = [[U(2020, 1), 100], [U(2022, 1), 200]], p = days(U(2020, 1), 1000, (i) => (i < 500 ? 100 : 150));
    const r = realSeries(p, cpi);
    expect(r[0][1]).toBe(200); expect(r.at(-1)![1]).toBe(150);
    const f = flatYears(r)!;
    expect(f.since).toBe(U(2020, 1)); expect(f.years).toBeCloseTo(999 / 365.25, 2);
    expect(afterYears(r, U(2020, 1), 1)).toBe(0); expect(afterYears(r, U(2020, 1), 5)).toBeNull();
  });
  it('S&P 500 pobiera się sprzed 1970 r.', () => { expect(yahooSpan('SPX')).toContain('period1=-'); expect(yahooSpan('AAPL')).toContain('period1=0'); });
});

describe('ETF i CME', () => {
  it('monthAverages pomija trwający i niepełny pierwszy miesiąc', () => {
    const f: Point[] = [[U(2024, 1, 11), 999], [U(2024, 2, 1), 10], [U(2024, 2, 2), 20], [U(2025, 2, 3), 50], [U(2025, 3, 3), 7]];
    expect(monthAverages(f, U(2025, 3, 10))).toEqual([{ m: 1, avg: 40, n: 2 }]);
  });
  it('holidayRows: dwie sesje przed 25 XII i okno 27 XII–5 I', () => {
    const f: Point[] = [[U(2025, 12, 22), 1], [U(2025, 12, 23), 2], [U(2025, 12, 24), 3], [U(2025, 12, 29), 10], [U(2026, 1, 5), 5], [U(2026, 1, 6), 100]];
    expect(holidayRows(f, [[U(2025, 12, 27), 300], [U(2026, 1, 5), 303]], U(2026, 2, 1))).toEqual([{ year: 2025, pre2: 5, gap: 15, gapDays: 2, stable: 3, done: true }]);
  });
  it('outflowAlarm skaluje się z historią', () => {
    const f = days(0, 200, (i) => (i >= 195 ? -100 : 10)), a = outflowAlarm(f)!;
    expect(a.now).toBe(-500); expect(a.hit).toBe(true);
    expect(outflowAlarm(f.slice(0, 50))).toBeNull();
  });
  it('parseCot: kontrakty × 5 BTC, rosnąco, bez błędnych wierszy', () => {
    const row = { report_date_as_yyyy_mm_dd: '2026-12-22T00:00:00.000', open_interest_all: '100', asset_mgr_positions_long: '30', asset_mgr_positions_short: '10', lev_money_positions_long: '5', lev_money_positions_short: '25' };
    expect(parseCot([row, { ...row, report_date_as_yyyy_mm_dd: '2026-12-15' }, {}])).toEqual([{ t: U(2026, 12, 15), oi: 500, am: 100, lev: -100 }, { t: U(2026, 12, 22), oi: 500, am: 100, lev: -100 }]);
    expect(parseCot({ error: 1 })).toEqual([]);
  });
  it('basisXmas: przed i po, a przed końcem okna liczy od 3 sesji', () => {
    const p = days(U(2025, 12, 1), 41, (i) => (i < 24 ? 6 : 3));
    expect(basisXmas(p, U(2026, 2, 1))).toEqual([{ year: 2025, before: 6, after: 3 }]);
  });
});

describe('kopacze, alty, apatia', () => {
  it('difficultyState i parser', () => {
    const d = parseDifficulty({ difficulty: [{ time: 0, difficulty: 1 }, { time: 1, difficulty: 100e12 }, { time: 2, difficulty: 90e12 }, { time: 3, difficulty: 99e12 }] });
    const s = difficultyState(d)!;
    expect(s.lastCh).toBeCloseTo(10); expect(s.drops).toHaveLength(1); expect(s.drops[0][1]).toBeCloseTo(-10); expect(s.yoy).toBeNull();
  });
  it('advanceDecline: suma różnic', () => {
    const up = days(0, 4, (i) => 1 + i), dn = days(0, 4, (i) => 9 - i);
    expect(advanceDecline([up, up, dn], 365, 3).map((p) => p[1])).toEqual([1, 2, 3]);
    expect(advanceDecline([up, dn], 365, 3)).toEqual([]);
  });
  it('apathyGauge: brak danych nie liczy się jako spełniony', () => {
    expect(apathyGauge({ social: 0.05, fng: 40, volPct: 10 })).toMatchObject({ met: 3, known: 3 });
    expect(apathyGauge({ social: null, fng: 10, volPct: 50 })).toMatchObject({ met: 0, known: 2 });
    expect(volumeRank(days(0, 200, (i) => 200 - i))).toBe(0);
  });
});

describe('spot i dźwignia', () => {
  it('perpShare, cvd i parser świec', () => {
    const k = parseFlow([[0, 0, 0, 0, 0, 0, 0, '100', 0, 0, '75'], [1]]);
    expect(k).toEqual([[0, 100, 75]]);
    expect(perpShare(k, [[0, 300, 100]], 1)).toEqual([[0, 75]]);
    expect(cvd([[0, 2e9, 1.5e9], [1, 2e9, 0.5e9]])).toEqual([[0, 1], [1, 0]]);
  });
  it('bookDepth zawęża pasmo do zasięgu arkusza', () => {
    const d = bookDepth([[99.5, 1e4], [99, 1e4]], [[100.5, 1e4], [103, 1e4]])!;
    expect(d.pct).toBeCloseTo(1); expect(d.bid).toBeCloseTo(1.985); expect(d.ask).toBeCloseTo(1.005);
  });
  it('dexGap porównuje te same dni', () => {
    expect(dexGap([[0, 50], [10 * DAY, 10]], [[10 * DAY, 4], [12 * DAY, 100]])).toEqual({ cex: 10, dex: 4 });
    expect(dexGap([], [[0, 1]])).toBeNull();
  });
  it('parsery: OKX, Hyperliquid, App Store, centra danych', () => {
    expect(parseOkxLs({ data: [['2000', '1.5'], ['1000', '2']] })).toEqual([[1000, 2], [2000, 1.5]]);
    expect(parseHyper([{ time: 1, fundingRate: '0.0000125' }])[0][1]).toBeCloseTo(10.95);
    const e = Array.from({ length: 60 }, (_, i) => ({ id: { attributes: { 'im:bundleId': i === 4 ? 'com.coinbase.Coinbase' : 'x' + i } } }));
    expect(parseAppRank({ feed: { entry: e } })).toBe(5); expect(parseAppRank({ feed: { entry: e.slice(10) } })).toBe(101); expect(parseAppRank({})).toBeNull();
    expect(parseDataCenters('month,total,data_centers\n2013-12,5,\n2014-01,6,1500')).toEqual([[U(2014, 1), 1500]]);
  });
});

it('summerRows: lato liczone osobno, obrót do reszty roku', () => {
  const b = days(U(2023, 1), 365, (i) => 100 + (i % 2)).map(([t, c]) => [t, c, [5, 6, 7].includes(new Date(t).getUTCMonth()) ? 50 : 100] as [number, number, number]);
  const r = summerRows(b, U(2024, 1, 2));
  expect(r).toHaveLength(1); expect(r[0].turn).toBeCloseTo(50); expect(r[0].vol).toBeCloseTo(r[0].volRest, 0); expect(r[0].done).toBe(true);
});
it('evenHtml: w strefie i poza nią', () => {
  expect(evenHtml(100, [['koszt STH', 103], ['cena realizowana', null]])).toContain('w strefie');
  expect(evenHtml(100, [['koszt STH', 150]])).toContain('Najbliższa strefa nad ceną');
});
