import { describe, expect, it } from 'vitest';
import { curveAt, curveRegime, inversionClock, normCdf, recessionProb, recessionProbSeries } from './yieldCurve';
import { globalLiquidity } from './liquidity';
import type { Point } from './stats';

const DAY = 86_400_000;
const T0 = Date.UTC(2024, 0, 1);
const line = (days: number, f: (i: number) => number): Point[] => Array.from({ length: days }, (_, i) => [T0 + i * DAY, f(i)] as Point);

describe('krzywa rentowności', () => {
  it('normCdf i model NY Fed', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6);
    expect(normCdf(1.96)).toBeCloseTo(0.975, 3);
    // spread 0 pp -> ok. 30% (Φ(−0,5333))
    expect(recessionProb(0)).toBeCloseTo(0.297, 2);
    expect(recessionProb(-1)).toBeGreaterThan(0.5);
    expect(recessionProb(2)).toBeLessThan(0.05);
  });

  it('reżim: krótkie spadają szybciej = bull steepener, długie rosną szybciej = bear steepener', () => {
    const y2 = line(120, (i) => 4.5 - i * 0.01);
    const y10 = line(120, () => 4.2);
    expect(curveRegime(y2, y10)?.id).toBe('bull-steep');
    const y2b = line(120, () => 4);
    const y10b = line(120, (i) => 4 + i * 0.008);
    expect(curveRegime(y2b, y10b)?.id).toBe('bear-steep');
    expect(curveRegime(line(120, (i) => 3 + i * 0.008), line(120, () => 4))?.id).toBe('bear-flat');
    expect(curveRegime(line(120, () => 4), line(120, () => 4))?.id).toBe('calm');
  });

  it('licznik odwrócenia: trwające i zakończone odwrócenie', () => {
    const inv = inversionClock(line(200, (i) => (i < 50 ? 0.5 : -0.3)));
    expect(inv?.inverted).toBe(true);
    expect(inv?.since).toBe(T0 + 50 * DAY);
    const back = inversionClock(line(400, (i) => (i < 50 ? 0.5 : i < 300 ? -0.3 : 0.2)));
    expect(back?.inverted).toBe(false);
    expect(back?.uninvertedAt).toBe(T0 + 300 * DAY);
    expect(back?.lastLength).toBe(249);
    // krótki epizod (70 dni) po długim odwróceniu nie przesuwa daty powrotu
    const short = inversionClock(line(600, (i) => (i < 50 ? 0.5 : i < 300 ? -0.3 : i < 450 ? 0.2 : i < 520 ? -0.1 : 0.3)));
    expect(short?.uninvertedAt).toBe(T0 + 300 * DAY);
  });

  it('krzywa w dniu i historia prawdopodobieństwa', () => {
    const get = (id: string) => (id === 'DGS10' ? line(10, () => 4) : undefined);
    const c = curveAt(get, T0 + 5 * DAY);
    expect(c[6]).toBe(4);
    expect(c[0]).toBeNull();
    expect(recessionProbSeries(line(62, () => 0)).length).toBe(3);
  });

  it('płynność globalna sumuje Fed, EBC i BoJ w dolarach', () => {
    const net: Point[] = [[T0 + 40 * DAY, 6000]];
    const g = globalLiquidity(net, [[T0, 6_000_000]], [[T0, 1.1]], [[T0, 7_000_000]], [[T0, 150]]);
    // 6000 + 6000 mld EUR × 1,1 + 700 bln JPY / 150
    expect(g[0][1]).toBeCloseTo(6000 + 6600 + 7_000_000 / 1500, 3);
  });
});
