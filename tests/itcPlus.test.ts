import { describe, it, expect } from 'vitest';
import { BANDS, bandPrice, quantileOf, regimeOf } from '../src/math/quantileFan';
import { cycleClock, forwardReturnByBand, timeInBands } from '../src/math/cycleClock';
import { divide, onchainRisk, scale, COMPONENTS } from '../src/math/onchainRisk';
import { percentileLast, stressRows } from '../src/math/macroStress';
import { assetRisk, momentum, monthly, ratioMonthly } from '../src/math/commodities';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;

describe('wachlarz kwantylowy Cowena', () => {
  it('odtwarza poziom Q1 z memo z 30.10.2026 (~72 100 USD)', () => {
    const q1 = bandPrice(BANDS[0], Date.UTC(2026, 9, 30));
    expect(q1).toBeGreaterThan(71_000);
    expect(q1).toBeLessThan(73_200);
  });
  it('pasma są uporządkowane i kwantyl rośnie z ceną', () => {
    const t = Date.UTC(2026, 11, 17);
    const p = BANDS.map((b) => bandPrice(b, t));
    for (let i = 1; i < p.length; i++) expect(p[i]).toBeGreaterThan(p[i - 1]);
    expect(quantileOf(p[3], t)).toBeCloseTo(50, 0);
    expect(quantileOf(p[0] * 0.5, t)).toBeLessThan(1);
    expect(regimeOf(p[3] * 1.01, t)).toContain('powyżej mediany');
  });
});

describe('zegar cyklu i pasma ryzyka', () => {
  const closes: Point[] = [];
  const start = Date.UTC(2011, 0, 1);
  for (let i = 0; i < 5800; i++) closes.push([start + i * DAY, 100 * Math.exp(i / 900) * (1 + 0.6 * Math.sin(i / 230))]);
  it('liczy dni od halvingu i okna', () => {
    const c = cycleClock(closes, Date.UTC(2026, 11, 17));
    expect(c.daysSinceHalving).toBe(Math.round((Date.UTC(2026, 11, 17) - Date.UTC(2024, 3, 20)) / DAY));
    expect(c.past.length).toBeGreaterThan(0);
  });
  it('czas w pasmach sumuje się do 100%', () => {
    const risk: Point[] = closes.map(([t], i) => [t, (i % 100) / 100]);
    const s = timeInBands(risk).reduce((a, b) => a + b, 0);
    expect(s).toBeCloseTo(100, 5);
    const fr = forwardReturnByBand(risk, closes, 365);
    expect(fr).toHaveLength(10);
    expect(fr[0].n).toBeGreaterThan(0);
  });
});

describe('ryzyko on-chain', () => {
  it('skaluje i składa średnią', () => {
    expect(scale(-0.5, COMPONENTS[0])).toBe(0);
    expect(scale(7, COMPONENTS[0])).toBe(1);
    const t = Date.UTC(2025, 0, 1);
    const r = onchainRisk({ 'mvrv-zscore': [[t, 3.25]], nupl: [[t, 0.25]] });
    expect(r.total).toBeCloseTo(0.5, 2);
    expect(r.series).toHaveLength(1);
  });
  it('dzieli serie po dniu', () => {
    expect(divide([[0, 10], [DAY, 20]], [[0, 5]])).toEqual([[0, 2]]);
  });
});

describe('stres makro', () => {
  it('percentyl i odwrócenie', () => {
    const pts: Point[] = Array.from({ length: 101 }, (_, i) => [i * DAY, i]);
    expect(percentileLast(pts)).toBe(1);
    const { rows } = stressRows((id) => (id === 'UMCSENT' || id === 'NFCI' ? pts : undefined));
    expect(rows.find((r) => r.d.id === 'NFCI')!.score).toBe(1);
    expect(rows.find((r) => r.d.id === 'UMCSENT')!.score).toBe(0);
  });
});

describe('surowce', () => {
  it('miesięczne średnie, ryzyko, momentum, proporcje', () => {
    const d: Point[] = Array.from({ length: 90 }, (_, i) => [Date.UTC(2020, 0, 1) + i * DAY, i < 31 ? 10 : 20]);
    const m = monthly(d);
    expect(m[0][1]).toBe(10);
    const mm: Point[] = Array.from({ length: 200 }, (_, i) => [Date.UTC(2000, i, 1), 100 + 50 * Math.sin(i / 10)]);
    const r = assetRisk(mm, 48);
    expect(r.length).toBeGreaterThan(50);
    r.forEach(([, v]) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); });
    expect(momentum([[0, 100], [1, 150]], 1)).toBe(50);
    expect(ratioMonthly([[Date.UTC(2020, 0, 5), 10]], [[Date.UTC(2020, 0, 20), 5]])).toEqual([[Date.UTC(2020, 0, 5), 2]]);
  });
});
