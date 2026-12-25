import { describe, it, expect } from 'vitest';
import { HALVINGS, detectCycles } from '../src/math/cycleStats';

describe('CycleStats dynamic halving and top', () => {
  it('should find last halving correctly', () => {
    const h = HALVINGS.filter(x => x.t <= Date.now()).pop();
    expect(h).toBeDefined();
    expect(h?.height).toBe(840000);
  });

  it('should detect cycles and top correctly', () => {
    const closes: [number, number][] = [
      [Date.UTC(2024, 3, 20), 60000],
      [Date.UTC(2025, 9, 6), 126000],
      [Date.UTC(2026, 0, 1), 90000]
    ];
    const cycles = detectCycles(closes);
    expect(cycles.length).toBeGreaterThan(0);
    const top = cycles.find(c => c.label === '2024')?.top;
    expect(top).toBeDefined();
    expect(top?.p).toBe(126000);
  });
});
