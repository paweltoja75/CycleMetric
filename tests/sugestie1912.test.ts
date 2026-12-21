import { describe, expect, it } from 'vitest';
import {
  arrSummary, cagr, capitulationIndex, cashflowBuffer, closesVsLevel, crossState, daysBelow, deathCrosses, hashVolSeries,
  horizonPick, leaderState, metcalfeFit, peakToCutMonths, premium200w, premiumPercentileSeries, returnSharpe, rollingCagr,
  threeBuckets, twoYearPeak,
} from '../src/math/cycleMetrics';
import { claimsRise, lateCycle, stressRows, yoySeries } from '../src/math/macroStress';
import { parseStooq, parseYahoo } from '../src/core/equityData';
import { parseMetcalfe } from '../src/core/metcalfeData';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const T0 = Date.UTC(2015, 0, 1);
const daily = (n: number, f: (i: number) => number, step = DAY): Point[] => Array.from({ length: n }, (_, i) => [T0 + i * step, f(i)] as Point);

describe('premia do 200W SMA (#200, #206, #207)', () => {
  it('liczy premię i odsetek historii powyżej', () => {
    const w = daily(400, (i) => (i < 399 ? 100 * Math.pow(1.01, i) : 100 * Math.pow(1.01, 398) * 0.7), 7 * DAY);
    const p = premium200w(w);
    expect(p.series.length).toBe(201);
    expect(p.now!).toBeGreaterThan(0);
    // ostatni tydzień spadł o 30%: cała wcześniejsza historia miała wyższą premię
    expect(p.shareAbove).toBe(1);
  });
  it('percentyl bez zaglądania w przyszłość', () => {
    const s = premiumPercentileSeries(daily(100, (i) => i), 10);
    expect(s.length).toBe(90);
    expect(s[s.length - 1][1]).toBe(1);
  });
});

describe('zwrot 4-letni (#205, #208, #204)', () => {
  it('CAGR i kroczący CAGR', () => {
    const s = daily(365 * 6, (i) => 100 * Math.pow(1.1, i / 365.25));
    expect(cagr(s, 4)!).toBeCloseTo(10, 0);
    const r = rollingCagr(s, 4);
    expect(r.length).toBeGreaterThan(50);
    expect(r[r.length - 1][1]).toBeCloseTo(10, 0);
    const a = arrSummary(r, 2.4);
    expect(a.shareAbove).toBe(1);
    expect(cagr(s.slice(0, 100), 4)).toBeNull();
  });
});

describe('krzyż śmierci (#182, #191)', () => {
  it('wykrywa bessę z dnem po krzyżu i krzyż złoty', () => {
    // wzrost, długi spadek o 80%, odbicie
    const s = daily(1400, (i) => (i < 500 ? 100 + i : i < 900 ? 600 * Math.pow(0.2, (i - 500) / 400) : 120 + (i - 900) * 2));
    const ep = deathCrosses(s);
    expect(ep.length).toBe(1);
    expect(ep[0].regime).toBe('bessa');
    expect(ep[0].lagDays).toBeGreaterThan(0);
    expect(ep[0].end).not.toBeNull();
    expect(crossState(s)!.death).toBe(false);
  });
});

describe('F&G jednocyfrowy (#190)', () => {
  it('liczy dni poniżej progu w oknie', () => {
    const f = daily(10, (i) => (i % 2 ? 5 : 30));
    expect(daysBelow(f, 10, T0, T0 + 9 * DAY)).toBe(5);
  });
});

describe('szczyt 2Y a obniżka (#202, #212)', () => {
  it('historia daje 8–15 mies.', () => {
    const m = peakToCutMonths();
    expect(Math.min(...m)).toBeGreaterThanOrEqual(7);
    expect(Math.max(...m)).toBeLessThanOrEqual(16);
  });
  it('potwierdza szczyt i podaje okno cięcia', () => {
    const y2 = daily(400, (i) => (i < 200 ? 4 + i / 100 : 6 - (i - 200) / 200));
    const fed = daily(400, () => 5.5);
    const p = twoYearPeak(y2, fed)!;
    expect(p.confirmed).toBe(true);
    expect(p.cutSince).toBe(false);
    expect(p.cutWindow![1]).toBeGreaterThan(p.cutWindow![0]);
  });
});

describe('późny cykl (#195, #199, #186, #187, #198)', () => {
  it('zasiłki ponad dołkiem roku', () => {
    const ic = daily(120, (i) => (i < 100 ? 200 : 260), 7 * DAY);
    const r = claimsRise(ic);
    expect(r[r.length - 1][1]).toBeCloseTo(30, 0);
  });
  it('pułapka Fed, gdy inflacja i praca naraz', () => {
    const m = (f: (i: number) => number) => daily(30, f, 30.44 * DAY);
    const S: Record<string, Point[]> = {
      CPIAUCSL: m((i) => 100 * Math.pow(1.002, i * i / 10)),
      CPILFESL: m((i) => 100 * Math.pow(1.004, i)),
      CPIENGSL: m((i) => 100 * Math.pow(1.015, i)),
      ICSA: daily(120, (i) => (i < 100 ? 200 : 270), 7 * DAY),
      UNRATE: m((i) => (i < 25 ? 3.5 : 4.4)),
    };
    const lc = lateCycle((id) => S[id]);
    expect(lc.parts.length).toBe(5);
    expect(lc.trap).toBe(true);
    expect(yoySeries(S.CPIENGSL).length).toBe(18);
    // nowe wiersze w panelu stresu
    const st = stressRows((id) => S[id]);
    expect(st.rows.some((r) => r.d.id === 'CLAIMS_RISE')).toBe(true);
    expect(st.rows.some((r) => r.d.id === 'ENERGY_YOY')).toBe(true);
  });
});

describe('on-chain (#166, #197, #162)', () => {
  it('indeks kapitulacji i stabilizacja zamknięć', () => {
    expect(capitulationIndex(50, 45).zone).toBe('kapitulacja');
    expect(capitulationIndex(45, 49).zone).toBe('ostrzeżenie');
    const c = daily(20, (i) => (i < 15 ? 90 : 110));
    const st = closesVsLevel(c, daily(20, () => 100))!;
    expect(st.streak).toBe(5);
    expect(st.aboveOfN).toBe(5);
  });
  it('zmienność hashrate', () => {
    const v = hashVolSeries(daily(100, (i) => 500 * (1 + (i % 2) * 0.1)));
    expect(v.length).toBe(70);
    expect(v[0][1]).toBeGreaterThan(0);
  });
});

describe('rynki (#183, #188, #193)', () => {
  it('lider i Sharpe', () => {
    const px = daily(400, (i) => (i < 300 ? 100 + i : 400 - (i - 300) * 2));
    const spx = daily(400, () => 100);
    const s = leaderState(px, spx)!;
    expect(s.drawdown).toBeLessThan(-40);
    expect(s.relSpx3m!).toBeLessThan(0);
    const r = returnSharpe(daily(800, (i) => 100 * Math.pow(1.0003, i) * (1 + 0.01 * Math.sin(i))), 1)!;
    expect(r.cagr).toBeGreaterThan(5);
    expect(r.sharpe).toBeGreaterThan(0);
  });
  it('parsery Yahoo i Stooq', () => {
    expect(parseYahoo({ chart: { result: [{ timestamp: [1, 2], indicators: { quote: [{ close: [10, null] }] } }] } })).toEqual([[1000, 10]]);
    expect(parseStooq('Date,Open,High,Low,Close,Volume\n2024-01-02,1,2,0.5,1.5,100')).toEqual([[Date.UTC(2024, 0, 2), 1.5]]);
  });
});

describe('Metcalfe i kalkulatory (#151, #201, #192, #184, #150)', () => {
  it('dopasowanie Metcalfe’a', () => {
    const rows = Array.from({ length: 500 }, (_, i) => ({ t: T0 + i * 7 * DAY, aa: 1e5 * (1 + i / 50), mcap: 1e9 * (1 + i / 50) ** 1.8, supply: 19e6 }));
    const f = metcalfeFit(rows)!;
    expect(f.b).toBeGreaterThan(1.5);
    expect(f.low).toBeLessThan(f.fair);
    expect(f.high).toBeGreaterThan(f.fair);
    expect(parseMetcalfe({ data: [{ time: '2024-01-01T00:00:00Z', AdrActCnt: '800000', CapMrktCurUSD: '8e11', SplyCur: '19500000' }] })).toHaveLength(1);
  });
  it('horyzont, bufor i koszyki', () => {
    expect(horizonPick(2)).toBe('pieniądz');
    expect(horizonPick(24)).toBe('kredyt');
    expect(horizonPick(60)).toBe('kapitał');
    expect(cashflowBuffer(12000, 3000, 1000)).toBe(6);
    expect(cashflowBuffer(1, 1000, 2000)).toBe(Infinity);
    const b = threeBuckets(1000);
    expect(b.liquidity + b.stayRich + b.getRich).toBeCloseTo(1000);
    expect(b.stayRich).toBe(750);
  });
});
