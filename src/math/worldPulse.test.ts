import { describe, expect, it } from 'vitest';
import { rawPart, WORLD, worldHistory, worldNow, yoyPct } from './worldPulse';
import { timeGrid } from './marketAggregate';
import type { Point } from './stats';

const DAY = 86_400_000;
const T0 = Date.UTC(2000, 0, 1);

/** Seria tygodniowa przez 20 lat; `f` od postępu 0–1. */
const ser = (f: (x: number) => number): Point[] => Array.from({ length: 1040 }, (_, i) => [T0 + i * 7 * DAY, f(i / 1040)] as Point);

describe('agregat rynku światowego', () => {
  it('bez krypto: żaden filar nie czyta BTC', () => {
    const ids = WORLD.flatMap((w) => w.parts.map((p) => p.id)).join(' ');
    expect(ids).not.toMatch(/BTC|MVRV|FNG/);
    expect(WORLD.length).toBe(6);
  });

  it('r/r w procentach', () => {
    const s: Point[] = [[0, 100], [365 * DAY, 110]];
    expect(yoyPct(s)[0][1]).toBeCloseTo(10);
  });

  it('kryzys na końcu ciągnie linię w dół, pompowanie w górę', () => {
    // na końcu: spready i stres rosną, giełda spada, pieniądz drożeje = kryzys
    const crisis = (x: number) => (x > 0.95 ? 10 : 1 + Math.sin(x * 40));
    const calm = (x: number) => (x > 0.95 ? -10 : 1 + Math.sin(x * 40));
    const mk = (bad: (x: number) => number, good: (x: number) => number) => (id: string): Point[] | undefined => {
      const badUp = ['NFCI', 'STLFSI4', 'BAMLH0A0HYM2', 'BAMLH0A3HYC', 'DTWEXBGS', 'DFII10', 'SAHMREALTIME', 'UNRATE', 'ICSA', 'DRTSCILM'];
      const goodUp = ['UMCSENT', 'T10YIE'];
      if (badUp.includes(id)) return ser(bad);
      if (goodUp.includes(id)) return ser(good);
      if (id === 'SP500' || id === 'NASDAQCOM') return ser((x) => 100 + good(x) * 5 + x * 50);
      return undefined;
    };
    const grid = timeGrid(T0, T0 + 1039 * 7 * DAY, 7);
    const down = worldHistory(mk(crisis, calm), grid);
    const up = worldHistory(mk(calm, crisis), grid);
    expect(down.line.at(-1)![1]).toBeLessThan(0.2);
    expect(up.line.at(-1)![1]).toBeGreaterThan(0.8);
    expect(worldNow(down).credit!).toBeLessThan(0.1);
  });

  it('brak danych = brak linii', () => {
    const h = worldHistory(() => undefined, timeGrid(T0, T0 + 100 * DAY, 7));
    expect(h.line).toEqual([]);
    expect(rawPart('M2_YOY', () => undefined)).toEqual([]);
  });
});
