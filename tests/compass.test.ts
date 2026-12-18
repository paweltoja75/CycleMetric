import { describe, expect, it } from 'vitest';
import { bottomWatch, drawdownPath, isMidterm, liquidityRisk, midtermMonths, mvrvRisk, percentileRank, summaryRisk, tideBoat, weeklyStreak } from '../src/math/compass';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 15);
const ramp = (n: number, f: (i: number) => number): Point[] => Array.from({ length: n }, (_, i) => [now - (n - 1 - i) * DAY, f(i)]);

describe('compass', () => {
  it('percentileRank', () => {
    const s = ramp(100, (i) => i);
    expect(percentileRank(s, 49, 10, now)).toBeCloseTo(0.5, 2);
    expect(percentileRank(s, 1000, 10, now)).toBe(1);
    expect(percentileRank(ramp(5, (i) => i), 2, 10, now)).toBeNull();
  });

  it('summaryRisk needs two parts and averages', () => {
    expect(summaryRisk(0.2, null, null).total).toBeNull();
    expect(summaryRisk(0.2, null, 40).total).toBeCloseTo((0.2 * 0.5 + 0.4 * 0.2) / 0.7, 5);
    expect(summaryRisk(0.2, null, 40, 0.1).total).toBeCloseTo(0.2 * 0.5 + 0.1 * 0.3 + 0.4 * 0.2, 5);
    expect(mvrvRisk(-1)).toBe(0);
    expect(mvrvRisk(7)).toBe(1);
  });

  it('liquidityRisk: rising dollar and spreads = high risk', () => {
    const r = liquidityRisk({ dxy: ramp(800, (i) => 90 + i / 10), net: ramp(800, (i) => 6000 - (i * i) / 100), hy: ramp(800, (i) => 3 + i / 400), y10: [] }, now);
    expect(r.total!).toBeGreaterThan(0.9);
    expect(r.parts.find((p) => p.id === 'y10')!.risk).toBeNull();
  });

  it('weeklyStreak counts closes above SMA', () => {
    const w = [...Array(60).fill(100), 120, 130];
    expect(weeklyStreak(w, 50)).toBe(2);
    expect(weeklyStreak([...Array(60).fill(100).map((v, i) => v + i), 80], 50)).toBe(-1);
    expect(weeklyStreak([1, 2], 50)).toBeNull();
  });

  it('drawdownPath and midterm months', () => {
    const c = ramp(10, (i) => 100 - i * 5);
    const d = drawdownPath(c, c[0][0], 100);
    expect(d[0]).toEqual([0, 0]);
    expect(d[2][1]).toBeCloseTo(-10, 5);
    expect(isMidterm(2026)).toBe(true);
    expect(isMidterm(2025)).toBe(false);
    const m = midtermMonths([[Date.UTC(2021, 11, 31), 100], [Date.UTC(2022, 0, 31), 90], [Date.UTC(2022, 1, 28), 99]]);
    expect(m[2022][0]).toBeCloseTo(-10, 5);
    expect(m[2022][1]).toBeCloseTo(10, 5);
  });

  it('bottomWatch counts known conditions', () => {
    const w = bottomWatch({ now: Date.UTC(2026, 9, 10), summary: 0.15, priceRisk: 0.25, mvrvZ: -0.2, fng: 50, streak50w: -3 });
    expect(w.met).toBe(4); // summary, price, mvrv, season
    expect(w.confirm.ok).toBe(false);
    expect(tideBoat(0.3, 0.2)!.cls).toBe('ok');
    expect(tideBoat(0.7, 0.8)!.cls).toBe('er');
  });
});

import { interestScore, parseWiki } from '../src/core/interestData';
describe('interest', () => {
  it('parses wikimedia and scores', () => {
    const p = parseWiki({ items: [{ timestamp: '2026121400', views: 5 }] });
    expect(p[0][0]).toBe(Date.UTC(2026, 11, 14));
    const pts = ramp(200, (i) => (i > 190 ? 1000 : 100));
    const s = interestScore(pts)!;
    expect(s.score).toBe(100);
    expect(interestScore(ramp(10, () => 1))).toBeNull();
  });
});

import { moodRisk } from '../src/math/compass';
import { summaryHistory } from '../src/math/riskTools';
describe('nastroje w ryzyku łącznym', () => {
  it('moodRisk uśrednia F&G, tłum i dźwignię', () => {
    expect(moodRisk({}).risk).toBeNull();
    expect(moodRisk({ fng: 40 }).risk).toBeCloseTo(0.4, 5);
    expect(moodRisk({ fng: 40, social: 0.1, lev: 70 }).risk).toBeCloseTo((0.4 + 0.1 + 0.7) / 3, 5);
    expect(summaryRisk(0.2, null, { fng: 40, social: 0.1 }).total).toBeCloseTo((0.2 * 0.5 + 0.25 * 0.2) / 0.7, 5);
  });
  it('historia bierze miesięczne ryzyko społeczne, także dla bieżącego miesiąca', () => {
    const t1 = Date.UTC(2024, 0, 10), t2 = Date.UTC(2024, 1, 5);
    const h = summaryHistory([[t1, 0.4], [t2, 0.4]], [], [[t1, 60], [t2, 60]], undefined, [[Date.UTC(2024, 0, 1), 0.2]]);
    expect(h[0][1]).toBeCloseTo((0.4 * 0.5 + 0.4 * 0.2) / 0.7, 5);
    expect(h[1][1]).toBeCloseTo(h[0][1], 5);
  });
});
