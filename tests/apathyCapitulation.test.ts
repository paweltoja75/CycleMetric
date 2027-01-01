import { describe, expect, it } from 'vitest';
import { detectApathyCapitulation } from '../src/math/socialRisk';

describe('detectApathyCapitulation', () => {
  it('wskazuje aktywną kapitulację z apatii przy niskim zainteresowaniu i umiarkowanym strachu', () => {
    const res = detectApathyCapitulation(0.05, 35);
    expect(res.active).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(50);
    expect(res.reason).toContain('dna apatycznego');
  });

  it('zwraca wynik nieaktywny przy zbyt wysokim zainteresowaniu', () => {
    const res = detectApathyCapitulation(0.25, 35);
    expect(res.active).toBe(false);
    expect(res.score).toBe(0);
  });

  it('zwraca wynik nieaktywny przy skrajnej panice F&G mimo niskiego zainteresowania', () => {
    const res = detectApathyCapitulation(0.05, 10);
    expect(res.active).toBe(false);
    expect(res.score).toBeLessThan(50);
  });

  it('obsługuje brakujące dane', () => {
    const res1 = detectApathyCapitulation(null, 35);
    expect(res1.active).toBe(false);
    expect(res1.score).toBe(0);

    const res2 = detectApathyCapitulation(0.05, null);
    expect(res2.active).toBe(false);
    expect(res2.score).toBe(0);
  });
});
