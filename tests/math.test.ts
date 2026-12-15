import { describe, expect, it } from 'vitest';
import { pearson, rollingCorrelation, yoy, valueAt, changeOver, type Point } from '../src/math/stats';
import { netLiquidity } from '../src/math/liquidity';
import { bennerPosition, detectCycles, cycleSeries, nextHalvingEta, presidentialPosition, monthStats, DAY } from '../src/math/cycleStats';
import { evaluatePowerLawRisk, powerLawFair } from '../src/math/powerLaw';

describe('stats', () => {
  it('pearson: identyczne serie = 1, odwrotne = -1', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
  });
  it('rollingCorrelation łączy tylko wspólne dni', () => {
    const t0 = Date.UTC(2024, 0, 1);
    const a: Point[] = [], b: Point[] = [];
    let pa = 100, pb = 50;
    for (let i = 0; i < 60; i++) {
      const r = Math.sin(i) * 0.02;
      pa *= 1 + r; pb *= 1 + r;
      a.push([t0 + i * DAY, pa]);
      if (i % 7 !== 6) b.push([t0 + i * DAY + 3600_000, pb]); // inna godzina, brak weekendów
    }
    const rc = rollingCorrelation(a, b, 20);
    expect(rc.length).toBeGreaterThan(5);
    // przy brakujących dniach zwrot BTC obejmuje 1 dzień, a drugiej serii 2 — korelacja dalej wysoka
    expect(rc[rc.length - 1][1]).toBeGreaterThan(0.5);
  });
  it('yoy, valueAt, changeOver', () => {
    const s: Point[] = [[Date.UTC(2024, 0, 1), 100], [Date.UTC(2025, 0, 1), 103]];
    expect(yoy(s)[0][1]).toBeCloseTo(3);
    expect(valueAt(s, Date.UTC(2024, 6, 1))).toBe(100);
    expect(valueAt(s, Date.UTC(2023, 6, 1))).toBeNull();
    expect(changeOver(s, 366)).toBe(3);
  });
});

describe('płynność netto', () => {
  it('bilans (mln) − TGA − RRP (mld)', () => {
    const t = Date.UTC(2025, 0, 1);
    const n = netLiquidity([[t, 7_000_000]], [[t, 800]], [[t, 200]]);
    expect(n[0][1]).toBe(6000);
  });
});

describe('cykle', () => {
  it('wykrywa szczyt i dno w syntetycznym cyklu', () => {
    const closes: Point[] = [];
    const start = Date.UTC(2014, 0, 1);
    for (let i = 0; i < 4000; i++) {
      const t = start + i * DAY;
      const p = 1000 + 900 * Math.sin(((t - Date.UTC(2016, 6, 9)) / DAY / 1460) * 2 * Math.PI);
      closes.push([t, p]);
    }
    const c = detectCycles(closes, Date.UTC(2025, 0, 1));
    const c16 = c.find((x) => x.label === '2016')!;
    expect(c16.top).not.toBeNull();
    const dTop = (c16.top!.t - c16.halving) / DAY;
    expect(dTop).toBeGreaterThan(300);
    expect(dTop).toBeLessThan(420);
    expect(cycleSeries(closes, c16, 'halving')[0][1]).toBeCloseTo(1, 2);
  });
  it('halving: szacunek z wysokości bloku', () => {
    const now = Date.UTC(2026, 11, 15);
    expect(nextHalvingEta(1_050_000 - 6 * 24, now)).toBe(now + DAY);
  });
  it('Benner i cykl prezydencki', () => {
    expect(bennerPosition(2026).now).toContain('dobrych');
    expect(bennerPosition(2026).nextHard).toBe(2032);
    const p = presidentialPosition(Date.UTC(2026, 11, 15));
    expect(p.year).toBe(2);
    expect(new Date(p.nextElection).getUTCFullYear()).toBe(2028);
  });
  it('sezonowość miesiąca', () => {
    const closes: Point[] = [];
    for (let y = 2018; y < 2024; y++) for (let m = 0; m < 12; m++) closes.push([Date.UTC(y, m, 28), 100 * (1 + (m === 11 ? 0.1 : 0)) * (1 + y / 1000)]);
    const s = monthStats(closes, 11)!;
    expect(s.n).toBeGreaterThan(3);
    expect(s.avg).toBeGreaterThan(5);
  });
});

describe('power law (zamrożone wyniki)', () => {
  it('wartość trendu w 2025 jest w rozsądnym zakresie', () => {
    const v = powerLawFair(Date.UTC(2025, 0, 1));
    expect(v).toBeGreaterThan(40_000);
    expect(v).toBeLessThan(150_000);
  });
  it('ryzyko w zakresie 0..1', () => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 100; i++) { const t = Date.UTC(2018, 0, 1) + i * 7 * DAY; pts.push([t, powerLawFair(t) * (1 + 0.5 * Math.sin(i / 8))]); }
    const r = evaluatePowerLawRisk(pts)!;
    expect(r.risk).toBeGreaterThanOrEqual(0);
    expect(r.risk).toBeLessThanOrEqual(1);
  });
});

import { WAVES, average, convergences, waveValue } from '../src/math/cycleWaves';
describe('fale cykli', () => {
  it('wartości w zakresie −1..1 i zbieżności po 2026', () => {
    for (const w of WAVES) for (let t = 1900; t < 2100; t += 7.3) { const v = waveValue(w.turns, t); expect(v).toBeGreaterThanOrEqual(-1.0001); expect(v).toBeLessThanOrEqual(1.0001); }
    expect(Math.abs(average(WAVES, 2026))).toBeLessThanOrEqual(1);
    const c = convergences(WAVES, 2026.9);
    expect(c.highs.length).toBe(3);
    expect(c.lows.every(([t]) => t > 2026.9)).toBe(true);
  });
});
