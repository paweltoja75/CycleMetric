import { describe, it, expect } from 'vitest';
import { pcePreElectionYoY } from '../src/math/pcePreElection';

describe('pcePreElectionYoY', () => {
  it('identifies pre-election and election years correctly and calculates yoy', () => {
    const t2023 = Date.parse('2023-06-01T00:00:00Z');
    const t2024 = Date.parse('2024-06-01T00:00:00Z');
    const t2025 = Date.parse('2025-06-01T00:00:00Z');
    const pts = [
      [t2023 - 365 * 86_400_000, 100],
      [t2023, 105],
      [t2024 - 365 * 86_400_000, 105],
      [t2024, 110.25],
      [t2025 - 365 * 86_400_000, 110.25],
      [t2025, 113],
    ] as Array<[number, number]>;

    const res = pcePreElectionYoY(pts);
    expect(res.length).toBeGreaterThan(0);
    const item2023 = res.find((r) => new Date(r.t).getUTCFullYear() === 2023);
    expect(item2023).toBeDefined();
    expect(item2023?.isPreElection).toBe(true);

    const item2024 = res.find((r) => new Date(r.t).getUTCFullYear() === 2024);
    expect(item2024).toBeDefined();
    expect(item2024?.isPreElection).toBe(true);

    const item2025 = res.find((r) => new Date(r.t).getUTCFullYear() === 2025);
    expect(item2025).toBeDefined();
    expect(item2025?.isPreElection).toBe(false);
  });
});
