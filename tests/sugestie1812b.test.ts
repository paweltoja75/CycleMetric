import { describe, expect, it } from 'vitest';
import { presYear } from '../src/features/cycles/cycleView';
import { dowSignal, housingSignal } from '../src/features/macro/businessView';
import { deflate } from '../src/features/macro/goldView';
import { ethSupports } from '../src/features/risk/altView';
import { derived } from '../src/math/macroStress';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const ser = (n: number, f: (i: number) => number, step = DAY, t0 = Date.UTC(2015, 0, 1)): Point[] => Array.from({ length: n }, (_, i) => [t0 + i * step, f(i)] as Point);

describe('sugestie 18.12, część 2', () => {
  it('rok cyklu prezydenckiego', () => {
    expect([2021, 2022, 2023, 2024, 2025, 2026, 2014, 2018].map(presYear)).toEqual([1, 2, 3, 4, 1, 2, 2, 2]);
  });
  it('rozpoczęte budowy: spadek od szczytu', () => {
    const h = ser(100, (i) => (i < 80 ? 1000 + i * 10 : 1790 - (i - 80) * 30), 30 * DAY);
    const r = housingSignal(h)!;
    expect(r.fromPeak).toBeLessThan(-20);
  });
  it('teoria Dowa wymaga potwierdzenia obu indeksów', () => {
    const down = ser(80, (i) => (i < 75 ? 100 : 80));
    const flat = ser(80, () => 100);
    expect(dowSignal(down, down)!.state).toBe('bear');
    expect(dowSignal(down, flat)!.state).toBe('none');
  });
  it('deflacja przez CPI', () => {
    const cpi: Point[] = [[0, 100], [10, 200]];
    expect(deflate([[0, 50], [10, 100]], cpi)).toEqual([[0, 100], [10, 100]]);
  });
  it('odsetki / podatki i dług r/r', () => {
    const g = (id: string) => ({ A091RC1Q027SBEA: [[1, 20]], W006RC1Q027SBEA: [[1, 100]], GFDEBTN: [[0, 100], [1, 100], [2, 100], [3, 100], [4, 110]] } as Record<string, Point[]>)[id];
    expect(derived('INT_TAX', g)).toEqual([[1, 20]]);
    expect(derived('DEBT_YOY', g)![0][1]).toBeCloseTo(10, 6);
  });
  it('ETH: złamane wsparcie z 2 lat', () => {
    const w = ser(220, (i) => (i < 212 ? 2000 + (i % 10) * 10 : 1500), 7 * DAY).map(([t, v]) => [t, v] as [number, number]);
    const e = ethSupports(w)!;
    expect(e.last).toBeLessThan(e.lo2);
  });
});
