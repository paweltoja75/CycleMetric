import { describe, expect, it } from 'vitest';
import { hasOHLC, weekAgg } from '../src/ui/chart/chartBridge';

describe('świece na Starcie', () => {
  it('składa dzienne świece w tygodniowe od poniedziałku', () => {
    const t0 = Date.UTC(2026, 11, 7); // poniedziałek
    const d = Array.from({ length: 10 }, (_, i) => ({ t: t0 + i * 864e5, o: 10 + i, h: 20 + i, l: 5 + i, c: 11 + i, v: 1 }));
    const w = weekAgg(d);
    expect(w).toHaveLength(2);
    expect(w[0]).toEqual({ t: t0, o: 10, h: 26, l: 5, c: 17, v: 7 });
    expect(w[1].o).toBe(17);
    expect(w[1].c).toBe(20);
  });
  it('rozpoznaje dane bez świec (tylko zamknięcia)', () => {
    expect(hasOHLC([{ t: 0, o: 1, h: 1, l: 1, c: 1, v: 0 }])).toBe(false);
    expect(hasOHLC([{ t: 0, o: 1, h: 2, l: 1, c: 1, v: 0 }])).toBe(true);
  });
});
