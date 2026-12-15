import { describe, expect, it } from 'vitest';
import { invertKlines, monthlyFromDaily, pairDef, ratioKlines } from '../src/core/pairData';
import type { Kline } from '../src/core/dataClient';
import { pctOver, ratioSeries, type Point } from '../src/math/stats';
import { fundingToAnnualPct, leverageTension } from '../src/math/leverage';
import { evaluatePowerLawRisk, powerLawRiskSeries } from '../src/math/powerLaw';
import { priceReadings } from '../src/math/realReadings';

const DAY = 86_400_000;

describe('pary', () => {
  it('iloraz i odwrotność', () => {
    const a: Kline[] = [[0, 100, 110, 90, 105, 1], [DAY, 105, 120, 100, 118, 1]];
    const b: Kline[] = [[0, 10, 11, 9, 10, 1]];
    const r = ratioKlines(a, b);
    expect(r).toHaveLength(1);
    expect(r[0][1]).toBeCloseTo(10);
    expect(r[0][4]).toBeCloseTo(10.5);
    expect(r[0][2]).toBeGreaterThanOrEqual(r[0][4]);
    const inv = invertKlines(r);
    expect(inv[0][4]).toBeCloseTo(1 / 10.5);
    expect(inv[0][2]).toBeGreaterThanOrEqual(inv[0][3]);
  });
  it('świece miesięczne', () => {
    const d: Kline[] = [];
    for (let i = 0; i < 62; i++) d.push([Date.UTC(2024, 0, 1) + i * DAY, i + 1, i + 2, i, i + 1.5, 1]);
    const m = monthlyFromDaily(d);
    expect(m).toHaveLength(3);
    expect(m[0][1]).toBe(1);
    expect(m[0][4]).toBe(31.5);
    expect(m[1][0]).toBe(Date.UTC(2024, 1, 1));
  });
  it('pary własne', () => {
    expect(pairDef('DOGE/USD').src).toBe('DOGEUSDT');
    expect(pairDef('SOL/BTC').src).toBe('SOLBTC');
    expect(pairDef('ETH/XAU').src).toEqual(['ETHUSDT', 'PAXGUSDT']);
    expect(pairDef('BTC/XAU').unit).toBe('oz');
  });
});

describe('statystyka', () => {
  it('iloraz serii z przeniesieniem weekendu', () => {
    const a: Point[] = [[0, 10], [2 * DAY, 12], [9 * DAY, 20]];
    const b: Point[] = [[0, 2], [DAY, 4]];
    const r = ratioSeries(a, b, 5);
    expect(r).toEqual([[0, 5], [2 * DAY, 3]]);
    expect(pctOver([[0, 100], [10 * DAY, 110]], 10)).toBeCloseTo(10);
  });
});

describe('dźwignia', () => {
  it('napięcie 0..100', () => {
    expect(fundingToAnnualPct(0.0001)).toBeCloseTo(10.95);
    expect(leverageTension({ fundingAnnualPct: 30, oiChange30dPct: 40, longShortRatio: 3 }).score).toBe(100);
    expect(leverageTension({ fundingAnnualPct: -5, oiChange30dPct: -20, longShortRatio: 0.8 }).score).toBe(0);
    expect(leverageTension({ fundingAnnualPct: null, oiChange30dPct: null, longShortRatio: null }).score).toBeNull();
  });
});

describe('ryzyko w czasie', () => {
  it('ostatni punkt historii = bieżące ryzyko', () => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 400; i++) {
      const t = Date.UTC(2017, 8, 1) + i * 7 * DAY;
      pts.push([t, 5000 * Math.exp(Math.sin(i / 30) + i / 300)]);
    }
    const s = powerLawRiskSeries(pts);
    const now = evaluatePowerLawRisk(pts)!;
    expect(s[s.length - 1][1]).toBeCloseTo(now.risk, 3);
    expect(Math.min(...s.map((p) => p[1]))).toBe(0);
  });
  it('odczyty z ceny', () => {
    const r = priceReadings({ price: 120, sma20w: 100, ema21w: 101, sma200w: 50, risk: 0.7, chg4w: 10 });
    expect(r.find((x) => x.id === 'px-bmsb')!.bias).toBe('bullish');
    expect(r.find((x) => x.id === 'px-risk')!.bias).toBe('bearish');
  });
});

import { summarize, toCsv, valueHistory } from '../src/math/ledger';
import { analyzeCycle } from '../src/math/loukas';

describe('rejestr', () => {
  it('średni koszt i zysk zrealizowany', () => {
    const s = summarize([
      { id: '1', d: '2024-01-01', a: 'BTC', side: 'buy', q: 1, p: 40000 },
      { id: '2', d: '2024-02-01', a: 'BTC', side: 'buy', q: 1, p: 60000 },
      { id: '3', d: '2024-03-01', a: 'BTC', side: 'sell', q: 0.5, p: 70000 },
    ])[0];
    expect(s.qty).toBeCloseTo(1.5);
    expect(s.avg).toBeCloseTo(50000);
    expect(s.realized).toBeCloseTo(10000);
    expect(s.invested).toBe(100000);
    expect(toCsv([{ id: '1', d: '2024-01-01', a: 'BTC', side: 'buy', q: 0.5, p: 1 }])).toContain('2024-01-01;BTC;kupno;0,5;1;0;""');
  });
  it('historia wartości', () => {
    const h = valueHistory([{ id: '1', d: '2024-01-02', a: 'BTC', side: 'buy', q: 2, p: 10 }], 'BTC', [[Date.UTC(2024, 0, 1), 9], [Date.UTC(2024, 0, 2), 10], [Date.UTC(2024, 0, 3), 12]]);
    expect(h).toEqual([[Date.UTC(2024, 0, 2), 20, 20], [Date.UTC(2024, 0, 3), 24, 20]]);
  });
});

describe('cykle Loukasa', () => {
  it('wykrywa dołki co ok. 60 dni', () => {
    const pts: Point[] = [];
    const t0 = Date.UTC(2023, 0, 1);
    for (let i = 0; i < 400; i++) pts.push([t0 + i * DAY, 100 + i * 0.1 + 10 * Math.sin(((i - 15) / 60) * 2 * Math.PI)]);
    const c = analyzeCycle(pts, t0 + 45 * DAY, 45, 75, t0 + 399 * DAY)!;
    expect(c).not.toBeNull();
    expect(c.avgLen).toBeGreaterThan(55);
    expect(c.avgLen).toBeLessThan(65);
  });
});

import { aggregate, intervalPlan, rangeBars, rangeTick } from '../src/core/pairData';
describe('interwały', () => {
  it('agregacja i plan', () => {
    const rows: Kline[] = [0, 1, 2, 3, 4, 5].map((i) => [i * 1000, i, i + 1, i - 1, i + 0.5, 1]);
    const a = aggregate(rows, 5, false, 1000);
    expect(a).toHaveLength(2);
    expect(a[0]).toEqual([0, 0, 5, -1, 4.5, 5]);
    expect(intervalPlan('45m')).toMatchObject({ base: '15m', factor: 3 });
    expect(intervalPlan('12M').monthly).toBe(true);
    const m: Kline[] = [];
    for (let i = 0; i < 24; i++) m.push([Date.UTC(2023, i, 1), i, i, i, i, 1]);
    expect(aggregate(m, 12, true)).toHaveLength(2);
  });
  it('wykres zakresowy', () => {
    expect(rangeTick(67000)).toBe(1);
    const r = rangeBars([[0, 100, 131, 100, 130, 1]], 10);
    expect(r.length).toBeGreaterThanOrEqual(3);
    for (const k of r.slice(0, -1)) expect(Math.abs(k[2] - k[3])).toBeCloseTo(10);
  });
});
