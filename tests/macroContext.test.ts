import { describe, it, expect } from 'vitest';
import { macroContext } from '../src/math/analog';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const T = Date.UTC(2020, 0, 1);
const daily = (n: number, f: (ago: number) => number): Point[] => Array.from({ length: n }, (_, i) => [T - (n - 1 - i) * DAY, f(n - 1 - i)]);

describe('tło makro w „Dziś przypomina”', () => {
  it('liczy decyzje Fed z ostatniego roku, bilans i dominację', () => {
    const rate = daily(800, (ago) => (ago > 500 ? 2.25 : ago > 150 ? 2.5 : ago > 100 ? 2.25 : 2)); // podwyżka dawniej niż rok temu, potem dwie obniżki
    const walcl = daily(800, (ago) => (ago >= 365 ? 4000 : 3600));
    expect(macroContext(T, rate, walcl, daily(10, () => 68))).toEqual({ cuts: 2, hikes: 0, balance: expect.closeTo(-10, 6), dom: 68 });
  });
  it('bez pełnego roku danych nie zgaduje', () => {
    expect(macroContext(T, daily(200, () => 2), [], [])).toEqual({ cuts: null, hikes: null, balance: null, dom: null });
  });
});
