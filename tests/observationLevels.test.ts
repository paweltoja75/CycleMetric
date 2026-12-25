import { describe, expect, it } from 'vitest';
import { calcGoldenPocket, calcObservationLevels, calcQuantileLevels } from '../src/math/observationLevels';
import type { Point } from '../src/math/stats';
import { DAY, HALVINGS } from '../src/math/cycleStats';

describe('observationLevels', () => {
  it('calculates Golden Pocket retracement from cycle top and bottom', () => {
    const h2020 = HALVINGS[2].t;
    const closes: Point[] = [
      [h2020 - 500 * DAY, 3200],
      [h2020 + 500 * DAY, 69000],
    ];

    const currentPrice = 60000;
    const result = calcGoldenPocket(closes, currentPrice, h2020 + 600 * DAY);

    expect(result).not.toBeNull();
    if (result) {
      expect(result.bottomPrice).toBe(3200);
      expect(result.topPrice).toBe(69000);

      const range = 69000 - 3200;
      expect(result.low).toBeCloseTo(69000 - 0.65 * range, 2);
      expect(result.high).toBeCloseTo(69000 - 0.618 * range, 2);

      const mid = (result.low + result.high) / 2;
      const expectedPct = ((currentPrice / mid) - 1) * 100;
      expect(result.pctDiff).toBeCloseTo(expectedPct, 2);
    }
  });

  it('returns null for Golden Pocket when closes are empty', () => {
    const result = calcGoldenPocket([], 50000);
    expect(result).toBeNull();
  });

  it('calculates Quantile Fan levels Q1 and Q50', () => {
    const t = Date.UTC(2024, 5, 1);
    const currentPrice = 65000;
    const levels = calcQuantileLevels(t, currentPrice);

    expect(levels).toHaveLength(2);
    expect(levels[0].name).toContain('Q1');
    expect(levels[0].price).toBeGreaterThan(0);
    expect(levels[1].name).toContain('Q50');
    expect(levels[1].price).toBeGreaterThan(levels[0].price);
  });

  it('assembles observation levels skipping unavailable items', () => {
    const h2020 = HALVINGS[2].t;
    const closes: Point[] = [
      [h2020 - 500 * DAY, 3200],
      [h2020 + 500 * DAY, 69000],
    ];

    const allLevels = calcObservationLevels({
      closes,
      currentPrice: 60000,
      realizedPrice: 53200,
      realizedDate: '23.11.2026',
      timestamp: h2020 + 600 * DAY,
    });

    expect(allLevels.map((l) => l.id)).toEqual(['realized', 'q_1', 'q_50', 'golden_pocket']);
    const realized = allLevels.find((l) => l.id === 'realized');
    expect(realized?.price).toBe(53200);
    expect(realized?.subText).toContain('23.11.2026');

    const noRealized = calcObservationLevels({
      closes,
      currentPrice: 60000,
      realizedPrice: null,
      timestamp: h2020 + 600 * DAY,
    });

    expect(noRealized.map((l) => l.id)).toEqual(['q_1', 'q_50', 'golden_pocket']);

    const noCloses = calcObservationLevels({
      closes: [],
      currentPrice: 60000,
      realizedPrice: 50000,
    });

    expect(noCloses.map((l) => l.id)).toEqual(['realized', 'q_1', 'q_50']);
  });
});
