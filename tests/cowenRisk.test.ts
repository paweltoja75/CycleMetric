import { describe, expect, it } from 'vitest';
import { cowenRiskSeries, priceAtRisk, withEarly } from '../src/math/cowenRisk';
import type { Point } from '../src/math/stats';

const D = 86_400_000;
describe('ryzyko w stylu Cowena', () => {
  const start = Date.UTC(2011, 7, 18);
  const closes: Point[] = Array.from({ length: 4000 }, (_, i) => [start + i * D, 10 * Math.exp(i / 600) * (1 + 0.5 * Math.sin(i / 230))]);
  it('dokleja dane 2010–2011', () => {
    const w = withEarly(closes);
    expect(w[0][0]).toBe(Date.UTC(2010, 6, 18));
    expect(w.length).toBe(closes.length + 396);
  });
  it('zakres 0–1 i brak przemalowania', () => {
    const a = cowenRiskSeries(closes)!;
    expect(a.series.every(([, v]) => v >= 0 && v <= 1)).toBe(true);
    const b = cowenRiskSeries(closes.slice(0, 3000))!;
    const t = b.series[b.series.length - 1][0];
    expect(a.series.find((p) => p[0] === t)![1]).toBeCloseTo(b.last, 10);
  });
  it('cena dla ryzyka odwraca wzór', () => {
    const a = cowenRiskSeries(closes)!;
    const p = priceAtRisk(a.last, a);
    expect(p / closes[closes.length - 1][1]).toBeCloseTo(1, 1);
    expect(priceAtRisk(0.9, a)).toBeGreaterThan(priceAtRisk(0.1, a));
  });
  it('wygładzanie zmniejsza szum', () => {
    const noisy: Point[] = closes.map(([t, v], i) => [t, v * (1 + 0.08 * (i % 2 ? 1 : -1))]);
    const jump = (s: Point[]) => s.slice(-500).reduce((m, p, i, arr) => (i ? m + Math.abs(p[1] - arr[i - 1][1]) : m), 0);
    expect(jump(cowenRiskSeries(noisy, 14)!.series)).toBeLessThan(jump(cowenRiskSeries(noisy, 0)!.series));
  });
});
