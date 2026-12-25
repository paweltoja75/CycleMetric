import { describe, it, expect } from 'vitest';
import { HALVINGS, detectCycles } from '../src/math/cycleStats';

describe('Cycle map dynamic tests', () => {
  it('should get last halving and detect top', () => {
    const h = HALVINGS.filter(x => x.t <= Date.now()).pop();
    expect(h).toBeDefined();
    const closes: [number, number][] = [
      [Date.UTC(2024, 3, 20), 60000],
      [Date.UTC(2025, 9, 6), 126000]
    ];
    const cycles = detectCycles(closes, Date.now());
    expect(cycles.length).toBeGreaterThan(0);
  });
});
