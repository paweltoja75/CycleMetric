import { describe, expect, it } from 'vitest';
import * as S from '../src/math/signals2412';
import { STRESS, stressScore } from '../src/math/macroStress';
import { parseOld } from '../src/core/onchainExtra';
import { parseGovernments } from '../src/core/treasuryData';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const T0 = Date.UTC(2020, 0, 1);
const pts = (v: number[], step = 1): Point[] => v.map((x, i) => [T0 + i * step * DAY, x] as Point);

describe('rezerwy banków do PKB (#268)', () => {
  it('liczy % PKB i napięcie z progów 12/10/8', () => {
    expect(S.reservesGdp([[T0 + DAY, 3000]], [[T0, 30000]])).toEqual([[T0 + DAY, 10]]);
    expect(S.reservesStress(13)).toBe(0);
    expect(S.reservesStress(10)).toBe(0.5);
    expect(S.reservesStress(7)).toBe(1);
    expect(S.reservesZone(9)).toContain('ostrzegawcza');
    const d = STRESS.find((s) => s.id === 'RES_GDP')!;
    expect(stressScore(d, [[T0, 8]])).toBe(1);
    expect(stressScore(d, [])).toBeNull();
  });
});

describe('presja refinansowania firm (#164, #217, #228)', () => {
  it('pokrycie odsetek i ocena rosnąca przy słabych zyskach', () => {
    expect(S.interestCover([[T0, 900]], [[T0, 100]])).toEqual([[T0, 10]]);
    const up = pts(Array.from({ length: 40 }, (_, i) => 10 + i), 91), down = pts(Array.from({ length: 40 }, (_, i) => 1000 - i * 20), 91);
    const one = pts(Array(40).fill(100), 91);
    const get = (id: string): Point[] | undefined => ({ BOGZ1FL104140006Q: up, A464RC1Q027SBEA: down, B471RC1Q027SBEA: one, DRBLACBS: up } as Record<string, Point[]>)[id];
    const r = S.refiPressure(get)!;
    expect(r.parts).toHaveLength(3);
    expect(r.score).toBe(1);
    expect(S.refiPressure(() => undefined)).toBeNull();
  });
});

describe('spłaszczenie krzywej i wyprzedaż (#268.2)', () => {
  const n = 500;
  const flat = pts(Array(n).fill(4));
  const y2 = pts(Array.from({ length: n }, (_, i) => (i < 200 ? 2 : Math.min(4, 2 + (i - 200) * 0.02))));
  const fall = pts(Array.from({ length: n }, (_, i) => (i < 200 ? 100 : Math.max(60, 100 - (i - 200) * 0.4))));
  it('łapie epizod raz i podaje zwrot po 180 dniach', () => {
    const s = S.squeezeSignal(y2, flat, fall, fall)!;
    expect(s.past).toHaveLength(1);
    expect(s.past[0].r180).toBeLessThan(0);
    expect(s.on).toBe(false);
  });
  it('bez spadku złota nie ma sygnału', () => expect(S.squeezeSignal(y2, flat, flat, fall)!.past).toHaveLength(0));
  it('brak danych', () => expect(S.squeezeSignal([], flat, flat, flat)).toBeNull());
});

describe('złoto a model (#268.5)', () => {
  it('odtwarza zależność od dolara i realnych stóp', () => {
    const N = 80, dxy = pts(Array.from({ length: N }, (_, i) => 100 + 8 * Math.sin(i / 5)), 30), real = pts(Array.from({ length: N }, (_, i) => 1 + Math.cos(i / 7)), 30);
    const gold = dxy.map(([t, v], i) => [t, 2000 * (v / 100) ** -1.5 * Math.exp(-0.1 * real[i][1])] as Point);
    const f = S.goldFair(gold, dxy, real)!;
    expect(f.bDxy).toBeCloseTo(-1.5, 5);
    expect(f.bReal).toBeCloseTo(-0.1, 5);
    expect(f.r2).toBeCloseTo(1, 5);
    expect(f.gap.at(-1)![1]).toBeCloseTo(0, 4);
    expect(S.goldFair(gold.slice(0, 10), dxy, real)).toBeNull();
  });
});

describe('tydzień kapitulacji (#268.3)', () => {
  type C = [number, number, number, number, number, number];
  const base: C[] = Array.from({ length: 40 }, (_, i) => [T0 + i * 7 * DAY, 100, 102, 98, 100, 10]);
  it('wolumen, knot i nowy dołek; niezamknięty tydzień pomija', () => {
    const w = base.map((x) => [...x] as C);
    w[30] = [w[30][0], 100, 101, 70, 95, 30];
    const r = S.capWeeks(w, T0 + 400 * DAY);
    expect(r).toHaveLength(1);
    expect(r[0].ratio).toBeCloseTo(3);
    expect(r[0].r4).toBeCloseTo((100 / 95 - 1) * 100);
    expect(r[0].r52).toBeNull();
    expect(S.capWeeks(w, w[30][0] + 3 * DAY)).toHaveLength(0);
    expect(S.capMedian(r, 'r4').n).toBe(1);
  });
});

describe('górnicy (#160, #169)', () => {
  it('próg J/TH maleje o połowę po halvingu i przy dwa razy droższym prądzie', () => {
    const a = S.breakEvenJth(80000, 3.125, 1000, 0.1)!;
    expect(a).toBeCloseTo(15, 5);
    expect(S.breakEvenJth(80000, 1.5625, 1000, 0.1)).toBeCloseTo(a / 2, 6);
    expect(S.breakEvenJth(80000, 3.125, 1000, 0.2)).toBeCloseTo(a / 2, 6);
    expect(S.breakEvenJth(80000, 3.125, 0, 0.1)).toBeNull();
    expect(S.blockSubsidy([1, 2, 3], 2)).toBe(12.5);
  });
});

describe('on-chain: Balanced, średnie, stare monety (#264, #265.3)', () => {
  it('Balanced = realizowana − terminal/21', () => expect(S.balancedPrice([[T0, 50000]], [[T0 + 3600_000, 210000]])).toEqual([[T0, 40000]]));
  it('średnia krocząca', () => expect(S.smooth(pts([1, 2, 3, 4]), 2).map((x) => x[1])).toEqual([1.5, 2.5, 3.5]));
  it('bierze tylko grupy powyżej 10 lat', () => {
    expect(parseOld([{ d: '2026-01-01', unixTs: '1767225600', age_7y_10y: 10, age_10y: 20, age_1y_2y: 70 }])[0][1]).toBeCloseTo(20);
    expect(parseOld([{ d: '2026-01-01', '7y10y': 10, over_10y: 30, d1: 60 }])[0][1]).toBeCloseTo(30);
    expect(parseOld([{ d: '2026-01-01', cos_innego: 5 }])).toEqual([]);
    expect(parseOld({ error: 'limit' })).toEqual([]);
  });
});

describe('ryzyko kwantowe (#165, #167, #265)', () => {
  it('indeks maleje z postępem ochrony', () => {
    expect(S.quantumPhase(35, ['szkic', 'szkic'])).toMatchObject({ index: 35, phase: 'obserwacja' });
    expect(S.quantumPhase(36, ['gotowa propozycja', 'szkic'])).toMatchObject({ phase: 'przygotowania' });
    expect(S.quantumPhase(35, ['wdrożona', 'wdrożona'])).toMatchObject({ index: 0, phase: 'ochrona wdrożona' });
  });
});

describe('BTC rządów (#224)', () => {
  it('sortuje i pomija puste', () => {
    const g = parseGovernments({ total_holdings: 30, governments: [{ name: 'A', total_holdings: 10 }, { country: 'US', total_holdings: 20 }, { name: 'C', total_holdings: 0 }] })!;
    expect(g.list.map((x) => x.name)).toEqual(['US', 'A']);
    expect(parseGovernments({ status: { error_code: 429 } })).toBeNull();
  });
});
