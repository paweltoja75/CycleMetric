import { describe, expect, it } from 'vitest';
import { belowRealized, liquidityRisk, smaDistance } from '../src/math/compass';
import { sma50Stretch } from '../src/features/macro/businessView';
import { extremeFear } from '../src/features/sentiment/fngView';
import { buildAlerts } from '../src/features/start/alertsView';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const days = (n: number, f: (i: number) => number, t0 = Date.UTC(2015, 0, 1)): Point[] => Array.from({ length: n }, (_, i) => [t0 + i * DAY, f(i)] as Point);

describe('sugestie z 18.12', () => {
  it('belowRealized liczy epizody pod ceną realizowaną i bieżący', () => {
    const rp = days(400, () => 100);
    const px = days(400, (i) => (i >= 50 && i < 150) || i >= 380 ? 90 : 110);
    const r = belowRealized(px, rp);
    expect(r.past).toEqual([[2015, 100]]);
    expect(r.now).toBe(20);
  });
  it('smaDistance i S&P względem 200W w ryzyku płynności', () => {
    const s = days(2000, (i) => 100 * Math.exp(i * i * 1e-6));
    const d = smaDistance(s, 1400);
    expect(d.length).toBeGreaterThan(500);
    expect(d[d.length - 1][1]).toBeGreaterThan(0);
    const liq = liquidityRisk({ dxy: [], net: [], hy: [], y10: [], spx: s }, s[s.length - 1][0]);
    expect(liq.parts.find((p) => p.id === 'spx')?.risk).toBeCloseTo(0, 1);
  });
  it('sma50Stretch: 10% pod średnią', () => {
    const s = days(60, (i) => (i < 59 ? 100 : 88));
    expect(sma50Stretch(s)!).toBeLessThan(-0.1);
  });
  it('extremeFear: epizody ≤ 10 i zwrot po 180 dniach', () => {
    const f = days(400, (i) => (i === 10 || i === 11 ? 8 : 40));
    const c = days(400, (i) => 100 + i);
    const r = extremeFear(f, c);
    expect(r.n).toBe(1);
    expect(r.med180).toBeCloseTo(((290 / 110) - 1) * 100, 3);
  });
  it('alert kapitulacji przy apatii', () => {
    expect(buildAlerts({ social: 0.05, capitAgo: 10 }).some((a) => a.text.startsWith('Kapitulacja przy apatii'))).toBe(true);
    expect(buildAlerts({ social: 0.3, capitAgo: 10 }).length).toBe(0);
  });
});

import { netLiquidity } from '../src/math/liquidity';
describe('płynność netto', () => {
  it('TGA w mln i w mld daje ten sam wynik', () => {
    const t = Date.UTC(2026, 11, 16);
    const a = netLiquidity([[t, 6_750_000]], [[t, 849_000]], [[t, 5]]);
    const b = netLiquidity([[t, 6_750_000]], [[t, 849]], [[t, 5]]);
    expect(a[0][1]).toBeCloseTo(5896, 3);
    expect(b[0][1]).toBeCloseTo(a[0][1], 3);
  });
});
