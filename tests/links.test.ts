import { describe, expect, it } from 'vitest';
import { parseExBal } from '../src/core/chainExtra';
import { factorySurvey, whyLink } from '../src/math/linkNodes';
import { alive, bhQ, buildNetwork, byRegime, corrP, effectiveN, hardShare, hierarchy, linkState, moodHistory, moodState, onGrid, pulls, tame, WEEK, type LinkNode } from '../src/math/links';
import type { Point } from '../src/math/stats';

const NOW = Date.UTC(2026, 11, 27);
const N = 700;
const time = (i: number): number => NOW - (N - 1 - i) * WEEK;
/** Powtarzalny generator liczb o rozkładzie zbliżonym do normalnego. */
function rng(seed: number): () => number {
  let s = seed;
  const u = (): number => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  return () => Array.from({ length: 12 }, u).reduce((a, b) => a + b, 0) - 6;
}
const node = (id: string, pts: Point[], kin: string[] = []): LinkNode => ({ id, name: id, short: id, group: 'x', pts, mode: 'diff', lag: 0, kin });
const walk = (steps: number[]): Point[] => { let v = 0; return steps.map((x, i) => [time(i), (v += x)] as Point); };

describe('sieć powiązań', () => {
  it('znajduje związek i jego wyprzedzenie, a kierunek ujemny opisuje jako ujemny', () => {
    const r = rng(1), e = rng(2), z = rng(3);
    const x = Array.from({ length: N }, r);
    const y = x.map((_, i) => -(x[i - 8] ?? 0) + 0.6 * e());
    const net = buildNetwork([node('X', walk(x)), node('Y', walk(y)), node('Z', walk(Array.from({ length: N }, z)))], NOW, time(0));
    const l = net.links.find((q) => q.a === 'X' && q.b === 'Y')!;
    expect(l.level).toBe('strong');
    expect(l.r).toBeLessThan(-0.6);
    expect(Math.abs(l.lead - 8)).toBeLessThanOrEqual(1);
    expect(l.state).toBe('holds');
    expect(hierarchy(net.links)[0].n).toBeGreaterThan(0);
    // X wyprzedza, więc to X pcha Y, a nie odwrotnie
    expect(pulls(net, 'Y').map((p) => p.id)).toContain('X');
    expect(pulls(net, 'X').map((p) => p.id)).not.toContain('Y');
  });

  it('niezależne serie prawie nigdy nie dają mocnych powiązań', () => {
    let strong = 0, tested = 0;
    for (let k = 0; k < 6; k++) {
      const net = buildNetwork(Array.from({ length: 10 }, (_, i) => node('N' + i, walk(Array.from({ length: N }, rng(100 + k * 10 + i))))), NOW, time(0));
      strong += net.links.filter((l) => l.level === 'strong').length;
      tested += net.tested;
    }
    expect(tested).toBe(270);
    expect(strong).toBeLessThanOrEqual(5);
  });

  it('widzi, że związek przestał działać, i nie usuwa go z listy', () => {
    const r = rng(5), e = rng(6);
    const x = Array.from({ length: N }, r);
    const y = x.map((v, i) => (i < N - 150 ? v : 0) + 0.5 * e());
    const net = buildNetwork([node('X', walk(x)), node('Y', walk(y))], NOW, time(0));
    expect(net.links).toHaveLength(1);
    expect(alive(net.links[0])).toBe(false);
    expect(net.links[0].since).toBeGreaterThan(time(N - 160));
  });

  it('pomija pary z tych samych składników', () => {
    const p = walk(Array.from({ length: N }, rng(9)));
    expect(buildNetwork([node('X', p, ['s']), node('Y', p, ['s'])], NOW, time(0)).tested).toBe(0);
  });

  it('dane miesięczne są znane dopiero po publikacji', () => {
    const pts: Point[] = [[Date.UTC(2026, 9, 1), 5]];
    expect(onGrid({ pts, lag: 43, slow: true }, [Date.UTC(2026, 10, 1), Date.UTC(2026, 10, 20)])).toEqual([NaN, 5]);
  });

  it('statystyka: nakładające się zmiany mają mniej niezależnych obserwacji', () => {
    expect(effectiveN(400, [0.75, 0.5, 0.25], [0.75, 0.5, 0.25])).toBeLessThan(200);
    expect(corrP(0.3, 100)).toBeCloseTo(0.0023, 3);
    expect(corrP(0, 100)).toBeCloseTo(1, 3);
    expect(bhQ([0.01, 0.04, 0.5])).toEqual([0.03, 0.06, 0.5]);
    expect(Math.max(...tame([1, 2, 3, 2, 1, 2, 500]))).toBeLessThan(10);
  });

  it('stan związku i zgodność przyczyny z danymi', () => {
    expect(linkState(-0.4, -0.5)).toBe('holds');
    expect(linkState(0.15, 0.5)).toBe('fades');
    expect(linkState(0.02, 0.5)).toBe('broken');
    expect(linkState(0.4, -0.5)).toBe('flipped');
    expect(whyLink('DXY', 'BTC', -0.3)?.fits).toBe(true);
    expect(whyLink('BTC', 'DXY', 0.3)?.fits).toBe(false);
    expect(whyLink('PMI', 'EXBAL', 1)).toBeNull();
  });

  it('euforia i strach z pokryciem albo bez', () => {
    expect(moodState(80, 0.7)).toBe('boom-ok');
    expect(moodState(80, 0.3)).toBe('boom-empty');
    expect(moodState(20, 0.7)).toBe('fear-empty');
    expect(moodState(20, 0.3)).toBe('fear-ok');
    expect(moodState(50, 0.3)).toBe('mid');
    expect(hardShare([{ id: 'M2', good: true }])).toBeNull();
  });

  it('historia nastroju liczy epizody, a nie tygodnie', () => {
    const up = (s: number): Point[] => walk(Array.from({ length: N }, () => s));
    const net = buildNetwork([['GLIQ', 1], ['M2', 1], ['POLICY', 1], ['DXY', -1], ['REAL', -1], ['BAA', -1]].map(([id, s]) => node(id as string, up(s as number))), NOW, time(0));
    const days = N * 7;
    const fng = Array.from({ length: days }, (_, i) => [NOW - (days - 1 - i) * 86_400_000, 80] as Point);
    const h = moodHistory(net, fng, up(1).map(([t, v]) => [t, v + 100]));
    expect(h.stats).toHaveLength(1);
    expect(h.stats[0]).toMatchObject({ state: 'boom-ok', episodes: 1, up: 1 });
  });

  it('podział na kryzys i pompowanie oddziela okresy', () => {
    const r = rng(11), e = rng(12);
    const x = Array.from({ length: N }, r);
    // związek działa tylko w pierwszej, „kryzysowej” części
    const y = x.map((v, i) => (i < N / 2 ? v : 0) + 0.5 * e());
    const net = buildNetwork([node('X', walk(x)), node('Y', walk(y))], NOW, time(0));
    const l = net.links[0] ?? { a: 'X', b: 'Y', lead: 0, h: 4 };
    const [crisis, , boom] = byRegime(net, l as never, walk(Array.from({ length: N }, () => 1)));
    expect(crisis!.r).toBeGreaterThan(0.7);
    expect(Math.abs(boom!.r)).toBeLessThan(0.4);
  });

  it('parser BTC na giełdach i ankiety przemysłu', () => {
    const data = Array.from({ length: 15 }, (_, i) => ({ time: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), SplyExNtv: i === 3 ? null : String(100 + i) }));
    const p = parseExBal({ data });
    expect(p.at(-1)).toEqual([Date.UTC(2026, 0, 15), 114]);
    expect(p).toHaveLength(2);
    expect(factorySurvey([[1, 10], [2, 4]], [[2, 8]])).toEqual([[2, 6]]);
  });
});
