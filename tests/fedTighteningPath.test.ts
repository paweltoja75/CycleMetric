import { describe, it, expect } from 'vitest';
import { cycleTypeOfYear, postFomcPaths, medianTrajectory, summarizePaths, type TighteningPath } from '../src/math/fedCycles';
import type { Point } from '../src/math/stats';

describe('fedTighteningPath', () => {
  it('correctly classifies political cycle years', () => {
    expect(cycleTypeOfYear(2016)).toBe('election');
    expect(cycleTypeOfYear(2017)).toBe('other');
    expect(cycleTypeOfYear(2018)).toBe('midterm');
    expect(cycleTypeOfYear(2019)).toBe('other');
    expect(cycleTypeOfYear(2020)).toBe('election');
    expect(cycleTypeOfYear(2022)).toBe('midterm');
    expect(cycleTypeOfYear(2024)).toBe('election');
    expect(cycleTypeOfYear(2026)).toBe('midterm');
  });

  it('detects rate hikes and computes 90-day trajectory', () => {
    const DAY = 86_400_000;
    const t0 = Date.UTC(2018, 2, 21);
    const fedRate: Point[] = [
      [t0 - 10 * DAY, 1.50],
      [t0, 1.75],
      [t0 + 10 * DAY, 1.75],
    ];

    const closes: Point[] = [];
    for (let d = -5; d <= 95; d++) {
      const price = d === 30 ? 1100 : d === 60 ? 900 : d === 90 ? 1200 : 1000;
      closes.push([t0 + d * DAY, price]);
    }

    const paths = postFomcPaths(fedRate, closes);
    expect(paths.length).toBe(1);
    const p = paths[0];
    expect(p.year).toBe(2018);
    expect(p.cycleType).toBe('midterm');
    expect(p.from).toBe(1.50);
    expect(p.to).toBe(1.75);
    expect(p.diff).toBeCloseTo(0.25);
    expect(p.pts[0]).toEqual([0, 0]);
    expect(p.ret30).toBeCloseTo(10);
    expect(p.ret60).toBeCloseTo(-10);
    expect(p.ret90).toBeCloseTo(20);
  });

  it('computes median trajectory across multiple tightening paths', () => {
    const p1: TighteningPath = {
      t: 1000,
      year: 2018,
      from: 1.5,
      to: 1.75,
      diff: 0.25,
      cycleType: 'midterm',
      pts: [[0, 0], [1, 5], [2, 10]],
      ret30: null,
      ret60: null,
      ret90: null,
    };
    const p2: TighteningPath = {
      t: 2000,
      year: 2022,
      from: 0.5,
      to: 1.0,
      diff: 0.5,
      cycleType: 'midterm',
      pts: [[0, 0], [1, -5], [2, -10]],
      ret30: null,
      ret60: null,
      ret90: null,
    };
    const p3: TighteningPath = {
      t: 3000,
      year: 2016,
      from: 0.5,
      to: 0.75,
      diff: 0.25,
      cycleType: 'election',
      pts: [[0, 0], [1, 1], [2, 2]],
      ret30: null,
      ret60: null,
      ret90: null,
    };

    const med = medianTrajectory([p1, p2, p3], 2);
    expect(med).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
  });

  it('summarizes returns and win rate', () => {
    const dummyPath = (r30: number, r60: number, r90: number): TighteningPath => ({
      t: 0,
      year: 2020,
      from: 1,
      to: 1.25,
      diff: 0.25,
      cycleType: 'election',
      pts: [],
      ret30: r30,
      ret60: r60,
      ret90: r90,
    });

    const paths: TighteningPath[] = [
      dummyPath(10, 5, 20),
      dummyPath(-5, -10, -15),
      dummyPath(2, 0, 5),
    ];

    const s = summarizePaths(paths);
    expect(s.count).toBe(3);
    expect(s.medianRet30).toBe(2);
    expect(s.medianRet60).toBe(0);
    expect(s.medianRet90).toBe(5);
    expect(s.winRate90).toBeCloseTo((2 / 3) * 100);
  });

  it('handles empty inputs gracefully', () => {
    expect(postFomcPaths([], [])).toEqual([]);
    expect(medianTrajectory([])).toEqual([]);
    const emptySum = summarizePaths([]);
    expect(emptySum.count).toBe(0);
    expect(emptySum.medianRet90).toBeNull();
    expect(emptySum.winRate90).toBeNull();
  });
});
