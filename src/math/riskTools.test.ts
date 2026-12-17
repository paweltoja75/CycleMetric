import { describe, expect, it } from 'vitest';
import { backtestRiskDca, bottomChange, bottomSignals, midtermAccumulator, riskMult, riskSteps, summaryHistory, weightedSummary } from './riskTools';
import type { Point } from './stats';

const DAY = 86_400_000;

describe('riskTools', () => {
  it('poziomy co 0,05', () => {
    const s = riskSteps();
    expect(s[0]).toBe(0.05);
    expect(s.at(-1)).toBe(0.95);
    expect(s.length).toBe(19);
  });
  it('strefa dna i histereza', () => {
    expect(bottomSignals([[0, 0.05], [1, 0.2], [2, 0.09]]).length).toBe(2);
    expect(bottomChange(null, 0.05)).toEqual({ inZone: true, enter: false });
    expect(bottomChange(false, 0.09)).toEqual({ inZone: true, enter: true });
    expect(bottomChange(true, 0.11)).toBeNull();
    expect(bottomChange(true, 0.13)).toEqual({ inZone: false, enter: false });
  });
  it('mnożnik z ryzyka', () => {
    expect(riskMult(0.1)).toBe(3);
    expect(riskMult(0.22)).toBe(2);
    expect(riskMult(0.28)).toBe(1.5);
    expect(riskMult(0.5)).toBe(1);
    expect(riskMult(0.8)).toBe(0);
  });
  it('backtest: tanie dni dostają więcej', () => {
    const closes: Point[] = [];
    const risk: Point[] = [];
    for (let i = 0; i < 70; i++) {
      const cheap = i < 35;
      closes.push([i * DAY, cheap ? 100 : 200]);
      risk.push([i * DAY, cheap ? 0.1 : 0.5]);
    }
    const b = backtestRiskDca(risk, closes, 0, 10)!;
    expect(b.flat.buys).toBe(10);
    expect(b.weighted.invested).toBe(5 * 30 + 5 * 10);
    expect(b.weighted.avg).toBeLessThan(b.flat.avg);
  });
  it('ryzyko łączne ważone', () => {
    expect(weightedSummary(1, 0, 0)).toBeCloseTo(0.5);
    expect(weightedSummary(1, null, 0)).toBeCloseTo(0.5 / 0.7);
    expect(weightedSummary(1, null, null)).toBeNull();
    const h = summaryHistory([[0, 0.4], [DAY, 0.6]], [[DAY, 0.2]], [[DAY, 50]]);
    expect(h.length).toBe(1);
    expect(h[0][1]).toBeCloseTo(0.3 + 0.06 + 0.1);
  });
  it('IV kwartał roku midterm', () => {
    const closes: Point[] = [];
    for (let t = Date.UTC(2022, 0, 1); t < Date.UTC(2025, 6, 1); t += DAY) closes.push([t, t < Date.UTC(2023, 0, 1) ? 100 : 300]);
    const rows = midtermAccumulator(closes, [9, 10, 11], Date.UTC(2025, 6, 1));
    expect(rows.length).toBe(1);
    expect(rows[0].year).toBe(2022);
    expect(rows[0].avg).toBeCloseTo(100);
    expect(rows[0].r1).toBeCloseTo(200);
    expect(rows[0].now).toBeCloseTo(200);
  });
});
