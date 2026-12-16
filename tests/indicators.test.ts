import { describe, expect, it } from 'vitest';
import { INDICATORS, defaultParams, rsi, runIndicator, sma, volumeProfile, type IBar } from '../src/math/indicators';

const DAY = 86_400_000;
const bars: IBar[] = Array.from({ length: 900 }, (_, i) => {
  const c = 100 * Math.exp(i * 0.004) * (1 + 0.1 * Math.sin(i / 20));
  return { t: Date.UTC(2015, 0, 1) + i * DAY, o: c * 0.99, h: c * 1.02, l: c * 0.97, c, v: 1000 + (i % 50) * 10 };
});
const ctx = { barDays: 1, genesis: Date.UTC(2009, 0, 3) };

describe('wskaźniki', () => {
  it('SMA i RSI dają poprawne wartości brzegowe', () => {
    expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]);
    const up = rsi([1, 2, 3, 4, 5, 6, 7, 8], 3);
    expect(up[7]).toBe(100);
  });

  it('każdy wskaźnik liczy się bez błędu i ma długość danych', () => {
    for (const d of INDICATORS) {
      const out = runIndicator({ uid: 'x', id: d.id, params: defaultParams(d) }, bars, ctx);
      expect(out, d.id).not.toBeNull();
      for (const l of out!.lines) {
        expect(l.vals.length, d.id).toBe(bars.length);
        expect(l.color, d.id).toBeTruthy();
      }
    }
  });

  it('RSI mieści się w 0–100, MACD ma histogram', () => {
    const r = runIndicator({ uid: 'a', id: 'rsi', params: { len: 14 } }, bars, ctx)!;
    const v = r.lines[0].vals.filter((x): x is number => x != null);
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...v)).toBeLessThanOrEqual(100);
    const m = runIndicator({ uid: 'b', id: 'macd', params: {} }, bars, ctx)!;
    expect(m.hist?.vals.some((x) => x != null)).toBe(true);
  });

  it('własne parametry zmieniają wynik', () => {
    const a = runIndicator({ uid: 'a', id: 'sma', params: { len: 10 } }, bars, ctx)!;
    const b = runIndicator({ uid: 'b', id: 'sma', params: { len: 50 } }, bars, ctx)!;
    expect(a.lines[0].vals[100]).not.toBe(b.lines[0].vals[100]);
    expect(b.lines[0].vals[48]).toBeNull();
  });

  it('profil wolumenu sumuje cały wolumen', () => {
    const vp = volumeProfile(bars, 0, 99, 20)!;
    const total = bars.slice(0, 100).reduce((s, k) => s + k.v, 0);
    expect(vp.vol.reduce((s, x) => s + x, 0)).toBeCloseTo(total, 3);
    expect(vp.poc).toBeGreaterThanOrEqual(0);
  });

  it('FVG znajduje lukę wzrostową', () => {
    const b: IBar[] = [
      { t: 0, o: 10, h: 11, l: 9, c: 10.5, v: 1 },
      { t: 1, o: 10.5, h: 14, l: 10.4, c: 13.8, v: 1 },
      { t: 2, o: 13.8, h: 15, l: 12, c: 14.5, v: 1 },
      { t: 3, o: 14.5, h: 15.5, l: 14, c: 15, v: 1 },
    ];
    const out = runIndicator({ uid: 'f', id: 'fvg', params: { count: 5, minPct: 0 } }, b, { barDays: 1, genesis: null })!;
    expect(out.boxes?.[0]).toMatchObject({ bot: 11, top: 12 });
  });
});

describe('Saz Cowen (port z Pine)', () => {
  it('kwantyle rosną i mediana 2025 jest w rozsądnym zakresie', async () => {
    const { cowenQuantiles } = await import('../src/math/indicators');
    const q = cowenQuantiles(Date.UTC(2025, 0, 1), Date.UTC(2009, 0, 1), 7.9914, 1)!;
    for (let k = 1; k < 7; k++) expect(q[k]).toBeGreaterThan(q[k - 1]);
    expect(q[3]).toBeGreaterThan(40_000);
    expect(q[3]).toBeLessThan(120_000);
  });

  it('prognoza wydłuża linie w przyszłość', () => {
    const out = runIndicator({ uid: 's', id: 'sazcowen', params: { forecast: 180 } }, bars, ctx)!;
    expect(out.lines[0].vals.length).toBe(bars.length + 180);
    expect(out.lines[0].vals[bars.length + 179]).not.toBeNull();
    const m2 = runIndicator({ uid: 's', id: 'sazcowen', params: { model: 2, traffic: 1 } }, bars, ctx)!;
    expect(m2.lines.some((l) => l.name === 'Knot COVID')).toBe(true);
    expect(m2.barColors?.length).toBe(bars.length);
  });
});

describe('CVDD Bands (AstralVision)', () => {
  it('parsuje odpowiedź Bitbo i liczy pasma jak w Pine', async () => {
    const { parseCvdd } = await import('../src/core/cvddData');
    const pts = parseCvdd({ data: [['2016-01-01', '100'], ['2020-01-01', '200'], ['bad', 'x']] });
    expect(pts).toHaveLength(2);
    const b: IBar[] = [{ t: Date.UTC(2021, 0, 1), o: 1, h: 1e9, l: 150, c: 1, v: 1 }];
    const out = runIndicator({ uid: 'c', id: 'cvdd', params: { glow: 0, source: 1 } }, b, { barDays: 1, genesis: null, ext: { cvdd: pts } })!;
    const mid = out.lines.find((l) => l.name === 'CVDD')!.vals[0]!;
    const bottom = out.lines.find((l) => l.name === 'CVDD dół')!.vals[0]!;
    const top = out.lines.find((l) => l.name === 'CVDD góra')!.vals[0]!;
    expect(mid).toBe(200);
    expect(bottom).toBeCloseTo(240);
    expect(top).toBeCloseTo(200 * Math.pow(10, -8.1775e-13 * b[0].t + 1.965805965), 6);
    expect(out.bg?.[0]).toBeTruthy();
  });

  it('bez danych pokazuje etykietę zamiast zmyślonych linii', () => {
    const out = runIndicator({ uid: 'c', id: 'cvdd', params: { source: 1 } }, bars, ctx)!;
    expect(out.lines).toHaveLength(0);
    expect(out.labels?.[0].text).toContain('brak danych');
  });
});

describe('CVDD z darmowego realized cap', () => {
  it('CSV CoinMetrics → realized cap, CVDD = rcap / 22 mln', async () => {
    const { parseCoinMetricsCsv } = await import('../src/core/cvddData');
    const csv = 'time,CapMVRVCur,CapMrktCurUSD,SplyCur\n2026-04-06,1.5,1500000000000,20000000\n2010-01-01,1,1,1\n';
    const d = parseCoinMetricsCsv(csv);
    const pts = d.rcap;
    expect(pts).toEqual([{ t: Date.UTC(2026, 3, 6), v: 1e12 }]);
    expect(d.rprice[0].v).toBe(50_000);
    const b: IBar[] = [{ t: Date.UTC(2026, 3, 7), o: 1, h: 2, l: 1, c: 1, v: 1 }];
    const out = runIndicator({ uid: 'c', id: 'cvdd', params: { glow: 0 } }, b, { barDays: 1, genesis: null, ext: { rcap: pts } })!;
    expect(out.lines.find((l) => l.name === 'CVDD')!.vals[0]).toBeCloseTo(1e12 / 22e6);
  });
});

describe('Saz Universal Cycle Overlay + RP', () => {
  it('liczy MA, LRP i Extension jak w Pine', () => {
    const rp = bars.map((k) => ({ t: k.t, v: 50 }));
    const out = runIndicator({ uid: 'u', id: 'sazcycle', params: {} }, bars, { ...ctx, ext: { rprice: rp } })!;
    const i = 500;
    const get = (n: string) => out.lines.find((l) => l.name === n)!.vals[i]!;
    expect(get('Realized Price')).toBe(50);
    expect(get('LRP (przesunięta RP)')).toBe(40);
    expect(get('Extension RP')).toBeCloseTo(40 * Math.pow(13, -5.7559e-13 * bars[i].t + 1.515617795), 6);
    expect(out.lines.find((l) => l.name === '200 SMA')!.width).toBe(3);
    const off = runIndicator({ uid: 'u', id: 'sazcycle', params: { s450: 0 } }, bars, ctx)!;
    expect(off.lines.find((l) => l.name === '450 SMA')!.hidden).toBe(true);
  });
});

describe('MA ribbon', () => {
  it('typy średnich: RMA, WMA, VWMA', async () => {
    const { rma, wma, vwma } = await import('../src/math/indicators');
    expect(wma([1, 2, 3], 3)[2]).toBeCloseTo((1 + 4 + 9) / 6);
    expect(rma([2, 2, 2, 2], 2)).toEqual([null, 2, 2, 2]);
    expect(vwma([10, 20], [1, 3], 2)[1]).toBeCloseTo(17.5);
    const out = runIndicator({ uid: 'm', id: 'maribbon', params: { type2: 1, show4: 0 } }, bars, ctx)!;
    expect(out.lines).toHaveLength(4);
    expect(out.lines[1].name).toContain('EMA');
    expect(out.lines[3].hidden).toBe(true);
  });
});

describe('panele ryzyka', () => {
  it('riskpl w zakresie 0–1 i normalizacja z pełnej historii', () => {
    const late = bars.map((k) => ({ ...k, t: k.t + 3 * 365 * DAY }));
    const btc = late.map((k) => ({ t: k.t, v: k.c }));
    const out = runIndicator({ uid: 'r', id: 'riskpl', params: { lo: 0.2, hi: 0.8 } }, late.slice(-100), { ...ctx, ext: { btc } })!;
    const v = out.lines[0].vals.filter((x): x is number => x != null);
    expect(v.length).toBe(100);
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...v)).toBeLessThanOrEqual(1);
  });
  it('mvrvr = cena / cena realizowana', () => {
    const rprice = bars.map((k) => ({ t: k.t, v: k.c / 2 }));
    const out = runIndicator({ uid: 'm', id: 'mvrvr', params: { lo: 1, hi: 3.5 } }, bars, { ...ctx, ext: { rprice } })!;
    expect(out.lines[0].vals[500]).toBeCloseTo(2, 5);
  });
});

import { ghostCycles } from '../src/math/indicators';
describe('nakładka poprzednich cykli', () => {
  const D = 86_400_000;
  const b = Array.from({ length: 4500 }, (_, i) => {
    const t = Date.UTC(2014, 0, 1) + i * D;
    const c = 100 * Math.exp(i / 1000);
    return { t, o: c, h: c, l: c, c, v: 0 };
  });
  it('duch zaczyna się od ceny obecnego dna i sięga w przyszłość', () => {
    const o = ghostCycles(b, { anchor: 0, c1: 1, c2: 1, damp: 100, forecast: 365 });
    expect(o.lines.length).toBe(2);
    const iCur = b.findIndex((k) => k.t >= Date.UTC(2022, 10, 21));
    expect(o.lines[0].vals[iCur]).toBeCloseTo(b[iCur].c, 6);
    expect(o.lines[0].vals.length).toBe(b.length + 365);
    expect(o.lines[0].vals[b.length + 100]).not.toBeNull();
  });
  it('tłumienie 50% daje mniejszy wzrost', () => {
    const f = ghostCycles(b, { anchor: 0, c1: 1, c2: 0, damp: 100, forecast: 0 }).lines[0].vals;
    const h = ghostCycles(b, { anchor: 0, c1: 1, c2: 0, damp: 50, forecast: 0 }).lines[0].vals;
    expect(h[b.length - 1]!).toBeLessThan(f[b.length - 1]!);
  });
});

import { hashRibbons, smaDays } from '../src/math/hashRibbons';
import { parseHashrate, parseStables } from '../src/core/chainExtra';
describe('hash ribbons i stablecoiny', () => {
  const D = 86_400_000;
  it('parsery', () => {
    expect(parseHashrate({ hashrates: [{ timestamp: 1700000000, avgHashrate: 5e20 }] })).toEqual([[1700000000000, 500]]);
    expect(parseStables([{ date: '1700000000', totalCirculatingUSD: { peggedUSD: 1.3e11 } }])).toEqual([[1700000000000, 130]]);
    expect(parseStables({})).toEqual([]);
  });
  it('SMA po dniach', () => {
    const s = Array.from({ length: 100 }, (_, i) => [i * D, 10] as [number, number]);
    expect(smaDays(s, 30).at(-1)![1]).toBe(10);
  });
  it('spadek hashrate = kapitulacja, potem odbicie', () => {
    const s = Array.from({ length: 300 }, (_, i) => [i * D, i < 150 ? 100 : i < 200 ? 70 : 120] as [number, number]);
    expect(hashRibbons(s.slice(0, 190))!.state).toBe('capitulation');
    const r = hashRibbons(s)!;
    expect(r.lastBuy).not.toBeNull();
  });
});
