import { describe, expect, it } from 'vitest';
import type { Kline } from '../src/core/dataClient';
import { CAPIT_DAILY, capitStats, findCapitulations, volumeZ } from '../src/math/capitulation';
import { fedTurns, rateExpectations, trajAt, trajectory } from '../src/math/fedCycles';
import { apathyRun, composite, logMinMax, monthlyUsdVolume } from '../src/math/socialRisk';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const T0 = Date.UTC(2020, 0, 1);

function series(n: number, f: (i: number) => { o: number; c: number; v: number; l?: number }): Kline[] {
  return Array.from({ length: n }, (_, i) => {
    const r = f(i);
    return [T0 + i * DAY, r.o, Math.max(r.o, r.c), r.l ?? Math.min(r.o, r.c), r.c, r.v] as Kline;
  });
}

describe('kapitulacje', () => {
  // spokojny rynek z lekko zmiennym wolumenem, kapitulacja w dniu 120, potem dryf w dół do dnia 135
  const k = series(200, (i) => {
    const base = 100;
    if (i === 120) return { o: 100, c: 85, v: 5000 };
    if (i > 120 && i <= 135) return { o: 85 - (i - 121), c: 85 - (i - 120), v: 1000 };
    if (i > 135) return { o: 70, c: 72, v: 1000 };
    return { o: base, c: base + (i % 2 ? 0.5 : -0.5), v: 1000 + (i % 7) * 20 };
  });

  it('z-score bez przyszłości i z resetem po zmianie źródła', () => {
    const z = volumeZ(k, 90);
    expect(z[89]).toBeNull();
    expect(z[120]!).toBeGreaterThan(10);
    const zs = volumeZ(k, 90, T0 + 100 * DAY);
    expect(zs[150]).toBeNull(); // po resecie w dniu 100 tło liczy się dopiero od dnia 190
    expect(zs[195]).not.toBeNull();
  });

  it('wykrywa kapitulację i liczy dryf', () => {
    const ev = findCapitulations(k, CAPIT_DAILY);
    expect(ev).toHaveLength(1);
    const e = ev[0];
    expect(e.idx).toBe(120);
    expect(e.candlePct).toBeCloseTo(-15, 5);
    expect(e.fwd[0]!).toBeLessThan(0);
    expect(e.depth!).toBeLessThan(-15);
    expect(e.barsToLow).toBe(15);
    expect(e.complete).toBe(true);
    const st = capitStats(ev, 4);
    expect(st.n).toBe(1);
    expect(st.lowerLowPct).toBe(100);
    expect(st.lowerPct[0]).toBe(100);
  });

  it('wzrostowa świeca z dużym wolumenem to nie kapitulacja', () => {
    const k2 = k.map((c, i) => (i === 120 ? ([c[0], 85, 100, 85, 100, 5000] as Kline) : c));
    expect(findCapitulations(k2, CAPIT_DAILY).filter((e) => e.idx === 120)).toHaveLength(0);
  });
});

describe('cykle Fed', () => {
  const r = (y: number, m: number, d: number, v: number): Point => [Date.UTC(y, m - 1, d), v];
  const rate: Point[] = [r(2015, 1, 1, 0.25), r(2015, 12, 17, 0.5), r(2016, 12, 15, 0.75), r(2017, 3, 16, 1.0), r(2017, 6, 15, 1.25), r(2017, 12, 14, 1.5), r(2018, 3, 22, 1.75), r(2018, 6, 14, 2.0), r(2018, 9, 27, 2.25), r(2018, 12, 20, 2.5), r(2019, 8, 1, 2.25), r(2019, 9, 19, 2.0), r(2020, 3, 4, 1.25), r(2020, 3, 16, 0.25), r(2022, 3, 17, 0.5), r(2022, 5, 5, 1.0), r(2022, 9, 22, 3.25), r(2023, 2, 2, 4.75), r(2023, 7, 27, 5.5), r(2024, 9, 19, 5.0)];
  it('wykrywa początki cykli', () => {
    const t = fedTurns(rate);
    expect(t.map((x) => `${new Date(x.t).getUTCFullYear()}-${x.kind}`)).toEqual(['2015-hike', '2016-hike', '2019-cut', '2022-hike', '2024-cut'] /* 2016: przerwa > 9 mies. = nowy cykl */);
  });
  it('trajektoria od dnia zero', () => {
    const closes: Point[] = Array.from({ length: 400 }, (_, i) => [T0 + i * DAY, 100 + i]);
    const tr = trajectory(closes, T0 + 100 * DAY, 30, 200);
    expect(tr[0][0]).toBe(-30);
    expect(trajAt(tr, 0)).toBeCloseTo(1, 6);
    expect(trajAt(tr, 100)!).toBeCloseTo(300 / 200, 6);
    expect(trajAt(tr, 250)).toBeNull();
  });
  it('oczekiwania stóp', () => {
    const e = rateExpectations(4.0, [{ label: '12', months: 12, v: 3.5 }, { label: 'x', months: 3, v: null }]);
    expect(e).toHaveLength(1);
    expect(e[0].diff).toBeCloseTo(-0.5, 6);
    expect(e[0].moves).toBe(-4);
  });
});

describe('ryzyko społeczne', () => {
  it('log min-max, średnia i apatia', () => {
    const a: Point[] = [[Date.UTC(2020, 0, 5), 10], [Date.UTC(2020, 1, 5), 1000], [Date.UTC(2020, 2, 5), 10]];
    const n = logMinMax(a);
    expect(n.map((p) => p[1])).toEqual([0, 1, 0]);
    expect(n[0][0]).toBe(Date.UTC(2020, 0, 1));
    const c = composite([n, [[Date.UTC(2020, 1, 1), 0.5]]]);
    expect(c[1][1]).toBeCloseTo(0.75, 6);
    expect(apathyRun(c)).toBe(1);
  });
  it('obrót miesięczny pomija bieżący miesiąc i promocję zero opłat', () => {
    const k: Kline[] = [
      [Date.UTC(2022, 5, 10), 1, 1, 1, 2, 10],
      [Date.UTC(2022, 7, 10), 1, 1, 1, 2, 10],
      [Date.UTC(2023, 5, 10), 1, 1, 1, 3, 10],
      [Date.UTC(2023, 6, 10), 1, 1, 1, 3, 10],
    ];
    const m = monthlyUsdVolume(k, 0, Date.UTC(2023, 6, 20));
    expect(m).toEqual([[Date.UTC(2022, 5, 1), 20], [Date.UTC(2023, 5, 1), 30]]);
  });
});

import { bottomWatch, topWatch } from '../src/math/compass';
describe('sygnały tłumu w obserwacji dna i szczytu', () => {
  it('apatia i świeża kapitulacja liczą się do dna, euforia do szczytu', () => {
    const b = bottomWatch({ now: Date.UTC(2026, 5, 1), social: 0.05, capitAgo: 20 });
    expect(b.items.find((x) => x.label.startsWith('Apatia'))!.ok).toBe(true);
    expect(b.items.find((x) => x.label.startsWith('Była kapitulacja'))!.ok).toBe(true);
    expect(bottomWatch({ now: Date.UTC(2026, 5, 1), capitAgo: 200 }).items.find((x) => x.label.startsWith('Była kapitulacja'))!.ok).toBe(false);
    expect(topWatch({ now: Date.UTC(2026, 5, 1), social: 0.9 }).items.find((x) => x.label.startsWith('Euforia uwagi'))!.ok).toBe(true);
    expect(bottomWatch({ now: Date.UTC(2026, 5, 1) }).items.find((x) => x.label.startsWith('Apatia'))!.ok).toBeNull();
  });
});
