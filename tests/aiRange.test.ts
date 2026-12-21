import { describe, expect, it } from 'vitest';
import { aiPrompt, rangeSummary } from '../src/math/aiRange';

const bars = [
  { t: Date.UTC(2024, 0, 1), o: 100, h: 110, l: 95, c: 105, v: 10 },
  { t: Date.UTC(2024, 0, 2), o: 105, h: 130, l: 104, c: 120, v: 12 },
  { t: Date.UTC(2024, 0, 3), o: 120, h: 121, l: 91, c: 99, v: 30 },
];

describe('Zakres AI', () => {
  it('podsumowanie zakresu', () => {
    const s = rangeSummary(bars)!;
    expect(s.hi).toBe(130);
    expect(s.lo).toBe(91);
    expect(s.change).toBeCloseTo(-0.01);
    expect(s.maxDd).toBeCloseTo(91 / 130 - 1);
    expect(rangeSummary([])).toBeNull();
  });
  it('pytanie zawiera zakres, świece i pytanie', () => {
    const p = aiPrompt('BTC/USD', '1D', bars, 'Wyjaśnij ten ruch');
    expect(p).toContain('2024-01-01 – 2024-01-03');
    expect(p).toContain('Pytanie: Wyjaśnij ten ruch');
    expect(p.split('\n').filter((l) => l.startsWith('2024-')).length).toBe(3);
  });
});
