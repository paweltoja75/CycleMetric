import { describe, it, expect } from 'vitest';
import { indicatorDef } from '../src/math/indicators';

describe('Floor Support Indicator', () => {
  it('computes percentage of 200W SMA and absolute fallback', () => {
    const def = indicatorDef('floor');
    expect(def).toBeDefined();
    const bars = Array.from({ length: 1500 }, (_, i) => ({
      t: i * 86400000,
      o: 10000,
      h: 10500,
      l: 9500,
      c: 10000 + i * 10,
      v: 1000,
    }));
    const outAbs = def!.compute(bars, { lo: 40000, hi: 42500 }, { barDays: 1, genesis: 0 });
    expect(outAbs.lines[0].vals[1499]).toBe(42500);
    expect(outAbs.lines[1].vals[1499]).toBe(40000);

    const outPct = def!.compute(bars, { lo: 90, hi: 110 }, { barDays: 1, genesis: 0 });
    expect(outPct.lines.length).toBe(2);
    expect(outPct.bands).toBeDefined();
    // średnia z ostatnich 1400 zamknięć (sprzed 1399 dni do dziś): 10000 + 10 × 799,5 = 17995
    expect(outPct.lines[0].vals[1499]).toBeCloseTo(17995 * 1.1, 4);
    expect(outPct.lines[1].vals[1000]).toBeNull();   // za mało historii: nie zmyślamy strefy
  });
});
