import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { backtest, baseline, episodes, freshAt, fwdReturn, rank } from '../src/math/signalBacktest';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000, WEEK = 7 * DAY;
const t0 = Date.UTC(2014, 0, 1);
const series = (n: number, f: (i: number) => number, step = DAY): Point[] => Array.from({ length: n }, (_, i) => [t0 + i * step, f(i)] as Point);

describe('trafność sygnałów', () => {
  it('epizody łączą kolejne tygodnie, przerwa ponad 90 dni zaczyna nowy', () => {
    const fires: Array<[number, boolean | null]> = Array.from({ length: 60 }, (_, i) => [t0 + i * WEEK, i < 3 || (i >= 8 && i < 10) || i >= 30 ? true : i === 20 ? null : false]);
    expect(episodes(fires)).toEqual([t0, t0 + 30 * WEEK]);
  });

  it('zwrot do przodu tylko gdy minął okres', () => {
    const c = series(800, (i) => 100 + i);
    expect(fwdReturn(c, t0, 365)).toBeCloseTo(365, 5);
    expect(fwdReturn(c, t0 + 600 * DAY, 365)).toBeNull();
  });

  it('dno trafione gdy po roku wyżej, szczyt gdy niżej; trwające epizody nie liczą się do n', () => {
    // cena rośnie przez 2 lata, potem spada
    const c = series(1500, (i) => (i < 730 ? 100 + i : 830 - (i - 730) * 0.5));
    const fires: Array<[number, boolean | null]> = Array.from({ length: 214 }, (_, i) => [t0 + i * WEEK, i === 0 || i === 90 || i === 200]);
    const dno = backtest('x', 'x', 'dno', fires, c);
    expect(dno.entries.length).toBe(3);
    expect(dno.n).toBe(2);
    expect(dno.hits).toBe(1);
    const top = backtest('y', 'y', 'szczyt', fires, c);
    expect(top.hits).toBe(1);
    expect(top.score).toBeCloseTo(0.5, 5);
    expect(baseline(c, fires.map(([t]) => t))).not.toBeNull();
  });

  it('freshAt odrzuca stary odczyt i przyszłość', () => {
    const s: Point[] = [[t0, 1], [t0 + 10 * DAY, 2]];
    expect(freshAt(s, t0 - DAY)).toBeNull();
    expect(freshAt(s, t0 + 12 * DAY)).toBe(2);
    expect(freshAt(s, t0 + 40 * DAY)).toBeNull();
    expect(freshAt(s, t0 + 40 * DAY, 31)).toBe(2);
  });

  it('ranking: 7 z 8 przed 1 z 1, a jeden epizod na końcu', () => {
    const mk = (key: string, n: number, hits: number) => ({ key, label: key, kind: 'dno' as const, n, hits, score: (hits + 1) / (n + 2), med90: null, med365: null, base365: null, entries: [], from: null });
    expect(rank([mk('a', 1, 1), mk('b', 8, 7), mk('c', 4, 2)]).map((r) => r.key)).toEqual(['b', 'c', 'a']);
  });

  it('każdy sygnał rankingu ma tę samą etykietę co wiersz listy Obserwacji', () => {
    const rankSrc = readFileSync('src/features/compass/signalRank.ts', 'utf8');
    const compassSrc = readFileSync('src/math/compass.ts', 'utf8');
    const labels = [...rankSrc.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
    expect(labels.length).toBeGreaterThan(15);
    for (const l of labels) expect(compassSrc, l).toContain(`'${l}'`);
  });
});
