import { describe, expect, it } from 'vitest';
import {
  FROTH_HIGH, QT_PERIODS, capexShare, cycleRoi, dxyState, ethStats, froth200w, opportunitySeries, pathBand, pathFrom,
  peakMoods, qtCompare, smaState, vol30, weeklySums,
} from '../src/math/signals2112';
import { disinflationRegime } from '../src/math/macroStress';
import { bottomWatch, topWatch } from '../src/math/compass';
import { parseTreasury } from '../src/core/treasuryData';
import { thinOld } from '../src/core/equityData';
import type { Cycle } from '../src/math/cycleStats';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const series = (t0: number, n: number, f: (i: number) => number, step = DAY): Point[] => Array.from({ length: n }, (_, i) => [t0 + i * step, f(i)] as Point);

describe('mnożnik 200W SMA (#215, #222, #232)', () => {
  it('strefa okazji poniżej 5% premii, euforii od 3×, szczyt w każdej epoce', () => {
    const prem = series(Date.UTC(2016, 0, 1), 520, (i) => (i === 100 ? 400 : i === 300 ? 250 : 20), 7 * DAY);
    const f = froth200w([...prem, [Date.UTC(2026, 0, 1), 3]])!;
    expect(f.zone).toBe('okazja');
    expect(f.mult).toBeCloseTo(1.03, 5);
    expect(froth200w([[0, 210]])!.zone).toBe('euforia');
    expect(froth200w([[0, 50]])!.zone).toBe('środek');
    // epoka 2016–2020: najwyżej 400% premii = 5×
    expect(f.peaks.find(([y]) => y === new Date(prem[100][0]).getUTCFullYear())?.[1]).toBeCloseTo(5, 5);
    expect(FROTH_HIGH).toBe(3);
  });
  it('warunek w Obserwacji dna i szczytu', () => {
    const b = bottomWatch({ now: Date.UTC(2026, 5, 1), prem200: 3 });
    expect(b.items.find((x) => x.label.includes('200W SMA'))!.ok).toBe(true);
    const t = topWatch({ now: Date.UTC(2026, 5, 1), prem200: 205 });
    expect(t.items.find((x) => x.label.includes('3× 200W'))!.ok).toBe(true);
    expect(bottomWatch({ now: 0 }).items.find((x) => x.label.includes('200W SMA'))!.ok).toBeNull();
  });
});

describe('porównywarka cykli: pas ±1σ i zwroty szczyt → szczyt (#233, #219)', () => {
  it('średnia geometryczna ścieżek i pas', () => {
    const a = series(0, 10, () => 2).map(([t, v], i) => [i, v] as Point);
    const b = series(0, 10, () => 8).map(([t, v], i) => [i, v] as Point);
    const band = pathBand([a, b])!;
    expect(band.n).toBe(2);
    expect(band.mean[0][1]).toBeCloseTo(4, 6);
    expect(band.lo[0][1]).toBeCloseTo(2, 6);
    expect(band.hi[0][1]).toBeCloseTo(8, 6);
    expect(pathBand([a])).toBeNull();
  });
  it('szczyt → szczyt i dno → dno ze średnią 3 ostatnich', () => {
    const c = (y: number, top: number, low: number, complete = true): Cycle => ({
      label: String(y), halving: Date.UTC(y, 0, 1), bottomBefore: { t: Date.UTC(y - 1, 0, 1), p: low }, top: { t: Date.UTC(y + 1, 11, 1), p: top }, bottomAfter: null, complete,
    });
    const r = cycleRoi([c(2012, 1000, 10), c(2016, 20000, 200), c(2020, 69000, 3200), c(2024, 126000, 15500, false)], Date.UTC(2027, 0, 1));
    expect(r.rows[0].peak).toBeCloseTo(20, 6);
    expect(r.rows[2].peak).toBeCloseTo(126000 / 69000, 6);
    expect(r.rows[2].bottom).toBeCloseTo(15500 / 3200, 6);
    const g = Math.exp((Math.log(20) + Math.log(3.45) + Math.log(126000 / 69000)) / 3);
    expect(r.peakAvg3![0]).toBeCloseTo(g, 6);
    // szczyt bieżącego cyklu nie liczy się, dopóki nie minął rok
    expect(cycleRoi([c(2020, 69000, 3200), c(2024, 126000, 15500, false)], Date.UTC(2026, 0, 1)).rows[0].peak).toBeNull();
  });
});

describe('analogia QT (#220, #231)', () => {
  it('ścieżka od startu QT i porównanie okresów', () => {
    const btc = series(Date.UTC(2017, 0, 1), 3600, (i) => 1000 + i);
    const p = pathFrom(btc, QT_PERIODS[0].start, QT_PERIODS[0].end);
    expect(p[0]).toEqual([0, 1]);
    const c = qtCompare(btc, btc);
    expect(c).toHaveLength(2);
    expect(c[0].btc!).toBeGreaterThan(1);
    expect(c[0].maxDd).toBe(0);
  });
});

describe('szczyt apatyczny czy mania (#241.6)', () => {
  it('ryzyko społeczne w miesiącu szczytu', () => {
    const soc = series(Date.UTC(2015, 6, 1), 130, (i) => (i < 40 ? 0.9 : 0.2), 30 * DAY);
    const cyc = (t: number): Cycle => ({ label: 'x', halving: t, bottomBefore: null, top: { t, p: 1 }, bottomAfter: null, complete: true });
    const m = peakMoods(soc, [cyc(Date.UTC(2017, 11, 1)), cyc(Date.UTC(2025, 9, 1)), cyc(Date.UTC(2013, 11, 1))]);
    expect(m.map((x) => x.kind)).toEqual(['mania', 'apatia']);
  });
});

describe('ETH na tle BTC (#239.7, #242.4)', () => {
  it('zmienność, obsunięcie, ETH/BTC', () => {
    const now = Date.UTC(2026, 11, 1);
    const eth = series(now - 999 * DAY, 1000, (i) => (i === 500 ? 4000 : 2000 + (i % 2) * 20));
    const btc = series(now - 999 * DAY, 1000, () => 100000);
    const e = ethStats(eth, btc, [], [], now)!;
    expect(e.ddAth).toBeCloseTo(-49.5, 0);
    expect(e.ratio).toBeCloseTo(0.0202, 4);
    expect(e.ratioAth).toBeCloseTo(0.04, 6);
    expect(e.vol30!).toBeGreaterThan(e.btcVol30!);
    expect(vol30(btc)).toBe(0);
  });
});

describe('dolar, koszt alternatywy, SMA 150, ETF, CapEx', () => {
  it('DXY przy oporze 106–107', () => {
    expect(dxyState([[0, 106.6]])!.zone).toBe('opór');
    expect(dxyState([[0, 99]])!.zone).toBe('pod');
    expect(dxyState([[0, 110]])!.zone).toBe('nad');
  });
  it('BTC 12 mies. minus bon 1Y', () => {
    const btc = series(Date.UTC(2020, 0, 1), 800, (i) => (i < 500 ? 100 : 110));
    const y1 = series(Date.UTC(2020, 0, 1), 800, () => 4);
    const s = opportunitySeries(btc, y1);
    expect(s[s.length - 1][1]).toBeCloseTo(6, 6);
  });
  it('SMA 150 i seria po tej samej stronie', () => {
    const s = smaState(series(0, 200, (i) => (i < 190 ? 200 - i * 0.5 : 300)), 150)!;
    expect(s.dist).toBeGreaterThan(0);
    expect(s.streak).toBe(10);
    expect(smaState(series(0, 100, () => 1))).toBeNull();
  });
  it('tygodniowe sumy przepływów', () => {
    const mon = Date.UTC(2026, 10, 30); // poniedziałek
    const w = weeklySums([[mon, 10], [mon + 2 * DAY, -3], [mon + 7 * DAY, 5]]);
    expect(w).toEqual([[mon, 7], [mon + 7 * DAY, 5]]);
  });
  it('udział inwestycji IT w PKB', () => {
    expect(capexShare([[1, 500], [2, 600]], [[1, 25000], [3, 1]])).toEqual([[1, 2]]);
  });
});

describe('reżim dezinflacji (#230)', () => {
  const mk = (cpiTail: number[], un: number[]) => {
    const cpi = series(Date.UTC(2020, 0, 1), 30, (i) => (i < 12 ? 100 : 100 * (1 + (cpiTail[Math.min(i - 12, cpiTail.length - 1)] ?? 3) / 100))).map(([t, v], i) => [t, i < 12 ? 100 : v] as Point);
    const u = un.map((v, i) => [Date.UTC(2021, i, 1), v] as Point);
    return (id: string) => (id === 'CPIAUCSL' ? cpi : id === 'UNRATE' ? u : undefined);
  };
  it('podażowa przy stabilnej pracy, popytowa przy rosnącym bezrobociu', () => {
    const tail = [...Array(11).fill(4), 3, 3, 3, 3, 3, 3, 3];
    expect(disinflationRegime(mk(tail, [4, 4, 4, 4, 4, 4, 4, 4]))!.label).toContain('podażowa');
    expect(disinflationRegime(mk(tail, [4, 4, 4, 4, 4, 4, 4.6, 4.6]))!.label).toContain('popytowa');
    expect(disinflationRegime(() => undefined)).toBeNull();
  });
});

describe('źródła: skarbce spółek i długa historia DXY', () => {
  it('parsuje CoinGecko public_treasury', () => {
    const t = parseTreasury({ total_holdings: 1_281_816, companies: [{ name: 'Strategy', symbol: 'MSTR.US', total_holdings: 853500 }, { name: 'X', symbol: 'X.US', total_holdings: 10 }] }, 5)!;
    expect(t.strategy).toBe(853500);
    expect(t.companies).toBe(1_281_816);
    expect(t.top).toHaveLength(2);
    expect(parseTreasury({})).toBeNull();
  });
  it('przerzedza historię starszą niż 3 lata', () => {
    const p = series(0, 3000, (i) => i);
    const t = thinOld(p);
    expect(t.length).toBeLessThan(p.length);
    expect(t[t.length - 1]).toEqual(p[p.length - 1]);
  });
});
