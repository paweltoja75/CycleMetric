import { describe, it, expect } from 'vitest';
import { existingHomeSalesSignal } from '../src/features/macro/businessView';

describe('existingHomeSalesSignal safety checks', () => {
  it('returns null for short arrays', () => {
    expect(existingHomeSalesSignal([])).toBeNull();
    expect(existingHomeSalesSignal([[1, 100]])).toBeNull();
  });
});
