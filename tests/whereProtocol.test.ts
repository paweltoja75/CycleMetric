import { describe, it, expect } from 'vitest';
import { clocks } from '../src/features/cycles/whereView';

describe('WhereView cryptographic risk phase', () => {
  it('includes cryptographic risk phase clock', () => {
    const cs = clocks(Date.now());
    const item = cs.find((c) => c.title === 'Faza ryzyka kryptograficznego');
    expect(item).toBeDefined();
    expect(item?.nav).toEqual({ page: 'analiza', feat: 'hashribbons' });
  });
});
