import { describe, expect, it } from 'vitest';
import {
  aggregateNow, aggregateSeries, aggregateVerdict, cycleRiskAt, expandingPercentile, meanOn, moodSeries, pillarExtremes, sampleOn, timeGrid,
} from './marketAggregate';
import type { Point } from './stats';

const DAY = 86_400_000;
const A = [Date.UTC(2010, 0, 1), Date.UTC(2014, 0, 1), Date.UTC(2018, 0, 1)];

describe('agregat rynku', () => {
  it('cykl: bierze ryzyko z tego samego dnia we wcześniejszych cyklach, bez przyszłości', () => {
    // ryzyko rośnie liniowo w każdym cyklu od 0 do ~1
    const risk: Point[] = [];
    for (let t = A[0]; t < A[2] + 1000 * DAY; t += DAY) {
      const k = t >= A[2] ? 2 : t >= A[1] ? 1 : 0;
      risk.push([t, Math.min(1, (t - A[k]) / (1460 * DAY))]);
    }
    expect(cycleRiskAt(risk, A[0] + 100 * DAY, A)).toBeNull(); // pierwszy cykl nie ma poprzednika
    const v = cycleRiskAt(risk, A[2] + 730 * DAY, A)!;
    expect(v).toBeGreaterThan(0.45);
    expect(v).toBeLessThan(0.55);
  });

  it('percentyl w czasie liczy tylko z przeszłości', () => {
    const s: Point[] = Array.from({ length: 60 }, (_, i) => [i * DAY, i] as Point);
    const p = expandingPercentile(s, true, 10);
    expect(p[p.length - 1][1]).toBe(1); // rosnąca seria: zawsze na szczycie własnej historii
    const inv = expandingPercentile(s, false, 10);
    expect(inv[inv.length - 1][1]).toBe(0);
  });

  it('średnia filarów wymaga minimum i pomija przeterminowane dane', () => {
    const grid = timeGrid(0, 10 * DAY, 1);
    const a: Point[] = grid.map((t) => [t, 0.2]);
    const b: Point[] = grid.map((t) => [t, 0.8]);
    const c: Point[] = [[0, 0.5]];
    const m = meanOn([a, b, c], grid, 3, 2 * DAY);
    expect(m.length).toBe(3); // c ważne tylko 2 dni
    expect(m[0][1]).toBeCloseTo(0.5);
    expect(aggregateSeries({ price: a, liq: b }, grid).length).toBe(0); // dwa filary to za mało
    expect(aggregateSeries({ price: a, liq: b, cycle: a }, grid)[0][1]).toBeCloseTo(0.4);
  });

  it('agregat teraz, werdykt i skrajne filary', () => {
    expect(aggregateNow({ price: 0.1, chain: 0.3, liq: null }).total).toBeNull();
    const n = { price: 0.1, chain: 0.3, mood: 0.2, liq: 0.8, stress: 0.6, cycle: 0.4 };
    expect(aggregateNow(n).total).toBeCloseTo(0.4);
    expect(aggregateVerdict(0.4)!.cls).toBe('ok');
    expect(aggregateVerdict(0.9)!.cls).toBe('er');
    const e = pillarExtremes(n);
    expect(e.cold!.id).toBe('price');
    expect(e.hot!.id).toBe('liq');
  });

  it('nastroje i próbkowanie', () => {
    const grid = timeGrid(0, 5 * DAY, 1);
    const fng: Point[] = grid.map((t) => [t, 40]);
    const m = moodSeries(fng, [[0, 0.6]], grid);
    expect(m[0][1]).toBeCloseTo(0.5);
    expect(sampleOn([[2 * DAY, 7]], grid, DAY).map((p) => p[1])).toEqual([7, 7]);
  });
});

import { pillarAgreement, pillarShort, PILLARS as P2 } from './marketAggregate';
describe('zgodność filarów', () => {
  it('rozjazd, gdy najwyższy i najniższy filar dzieli co najmniej 0,4', () => {
    const a = pillarAgreement({ price: 0.1, chain: 0.15, liq: 0.8 });
    expect(a?.split).toBe(true);
    expect(a?.cold.id).toBe('price');
    expect(a?.hot.id).toBe('liq');
    expect(pillarAgreement({ price: 0.3, chain: 0.4, liq: 0.5 })?.split).toBe(false);
    expect(pillarAgreement({ price: 0.3 })).toBeNull();
  });
  it('krótka nazwa bez nawiasu', () => {
    expect(pillarShort(P2.find((p) => p.id === 'liq')!)).toBe('Płynność');
  });
});
