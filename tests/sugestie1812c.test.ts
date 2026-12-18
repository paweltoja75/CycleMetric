import { describe, expect, it } from 'vitest';
import { meanReversionIndex, mriText, quantile } from '../src/math/meanReversion';
import { btcSupplyAt, stableDominance, stableDomSignal } from '../src/math/stablecoins';
import { demandDestruction, dominoChain } from '../src/math/commodities';
import { derived, fedVsNeutral, quarterRatio, stressRows } from '../src/math/macroStress';
import { realEstatePhase, WAVES } from '../src/math/cycleWaves';
import { ppiPressure, realHomePrices } from '../src/features/macro/businessView';
import { worldSpreads } from '../src/features/macro/curveView';
import { dollarLoss, dollarPower, realizedVol } from '../src/features/macro/goldView';
import { somaShare } from '../src/features/macro/liquidityView';
import { buildAlerts } from '../src/features/start/alertsView';
import { bottomWatch, topWatch } from '../src/math/compass';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const ser = (n: number, f: (i: number) => number, step = DAY, t0 = Date.UTC(2012, 0, 1)): Point[] => Array.from({ length: n }, (_, i) => [t0 + i * step, f(i)] as Point);
const MONTH = 30.44 * DAY;

describe('Mean Reversion Index', () => {
  // cena z cyklami wokół trendu: sinus na wykładniczym wzroście
  const closes = ser(3000, (i) => 100 * Math.exp(i / 800) * Math.exp(0.6 * Math.sin(i / 180)));
  const r = meanReversionIndex(closes)!;
  it('liczy indeks 0–1 i decyle', () => {
    expect(r).not.toBeNull();
    expect(r.series.every(([, v]) => v >= 0 && v <= 1)).toBe(true);
    expect(r.q10).toBeLessThan(r.q90);
    expect(r.decile).toBeGreaterThanOrEqual(1);
    expect(r.decile).toBeLessThanOrEqual(10);
    expect(r.parts.length).toBeGreaterThanOrEqual(3);
  });
  it('wysoko na szczytach sinusa, nisko na dołkach', () => {
    const at = (day: number) => { const t = closes[day][0]; return r.series.reduce((b, p) => (Math.abs(p[0] - t) < Math.abs(b[0] - t) ? p : b))[1]; };
    // szczyt sin(i/180) przy i = 180*(π/2 + 2πk); dołek przy 180*(3π/2 + 2πk)
    const top = Math.round(180 * (Math.PI / 2 + 2 * Math.PI)), bot = Math.round(180 * (1.5 * Math.PI + 2 * Math.PI));
    expect(at(top)).toBeGreaterThan(0.5);
    expect(at(top) - at(bot)).toBeGreaterThan(0.25);
  });
  it('kotwice on-chain wchodzą do średniej, gdy jest historia', () => {
    const rp = closes.map(([t, v]) => [t, v * 0.6] as Point);
    const r2 = meanReversionIndex(closes, { 'realized-price': rp })!;
    expect(r2.parts.some((p) => p.id === 'realized-price')).toBe(true);
    expect(mriText(r2).length).toBeGreaterThan(10);
  });
  it('za mało danych = null; kwantyl', () => {
    expect(meanReversionIndex(ser(100, () => 1))).toBeNull();
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
  });
});

describe('stablecoiny i podaż BTC', () => {
  it('podaż BTC z harmonogramu halvingów', () => {
    expect(btcSupplyAt(Date.UTC(2024, 3, 20))).toBeCloseTo(19_687_500, -3);
    expect(btcSupplyAt(Date.UTC(2026, 0, 1))).toBeGreaterThan(19.9e6);
    expect(btcSupplyAt(Date.UTC(2200, 0, 1))).toBeLessThanOrEqual(21e6);
  });
  it('dominacja i wybicie ponad maksimum 90 dni', () => {
    const t0 = Date.UTC(2025, 0, 1);
    const closes = ser(200, () => 100_000, DAY, t0);
    const st = ser(200, (i) => (i < 195 ? 200 : 260), DAY, t0);
    const dom = stableDominance(st, closes);
    expect(dom[0][1]).toBeGreaterThan(5);
    expect(dom[0][1]).toBeLessThan(15);
    expect(stableDomSignal(dom)?.state).toBe('riskoff');
    expect(stableDomSignal(stableDominance(ser(200, () => 200, DAY, t0), closes))?.state).not.toBe('riskoff');
  });
});

describe('surowce: destrukcja popytu i kaskada', () => {
  const m = (n: number, f: (i: number) => number) => ser(n, f, MONTH, Date.UTC(2010, 0, 1));
  it('spadek miedzi i ropy przy malejącej inflacji = destrukcja', () => {
    const cu = m(120, (i) => (i < 110 ? 8000 + i * 10 : 9000 - (i - 110) * 300));
    const oil = m(120, (i) => (i < 110 ? 70 + i * 0.1 : 80 - (i - 110) * 3));
    const be = ser(500, (i) => 2.5 - i * 0.002, DAY, Date.UTC(2018, 10, 1));
    const d = demandDestruction(cu, oil, be);
    expect(d.state).toBe('destruction');
    expect(d.risk).not.toBeNull();
  });
  it('kaskada zaznacza ujemne momentum', () => {
    const up = m(10, (i) => 100 + i), down = m(10, (i) => 100 - i);
    const c = dominoChain([{ name: 'BTC', m: down }, { name: 'miedź', m: up }]);
    expect(c.map((x) => x.down)).toEqual([true, false]);
  });
});

describe('stres: nowe wiersze', () => {
  const q = (n: number, f: (i: number) => number) => ser(n, f, 91 * DAY, Date.UTC(1990, 0, 1));
  it('iloraz kwartalny i wskaźnik Buffetta', () => {
    const eq = q(40, () => 50_000_000), gdp = q(40, () => 25_000);
    expect(quarterRatio(eq, gdp, 0.1)[0][1]).toBeCloseTo(200);
    const get = (id: string) => ({ NCBEILQ027S: eq, GDP: gdp, A091RC1Q027SBEA: q(40, () => 1000), FDEFX: q(40, () => 900) } as Record<string, Point[]>)[id];
    expect(derived('BUFFETT', get)![0][1]).toBeCloseTo(200);
    expect(derived('INT_DEF', get)![0][1]).toBeCloseTo(111.1, 1);
  });
  it('stopa Fed minus neutralna, miesięcznie', () => {
    const up = ser(400, () => 4.5, DAY, Date.UTC(2024, 0, 1));
    const n = [[Date.UTC(2023, 11, 1), 2.5]] as Point[];
    const g = fedVsNeutral(up, n);
    expect(g.length).toBeGreaterThan(10);
    expect(g.length).toBeLessThan(16);
    expect(g[g.length - 1][1]).toBeCloseTo(1.875);
  });
  it('stressRows ma nowe wiersze', () => {
    const ids = stressRows(() => undefined).rows.map((r) => r.d.id);
    expect(ids).toEqual(expect.arrayContaining(['BUFFETT', 'INT_DEF', 'FED_NEUTRAL', 'EPUTRADE']));
  });
});

describe('cykle i nieruchomości', () => {
  it('faza cyklu 18-letniego', () => {
    expect(realEstatePhase(2012.5).name).toBe('Odbicie');
    expect(realEstatePhase(2020.0).name).toBe('Spowolnienie w połowie cyklu');
    expect(realEstatePhase(2026.5).name).toBe('Klątwa zwycięzcy');
    expect(realEstatePhase(2028.5).n).toBe(6);
    expect(realEstatePhase(2031).name).toBe('Odbicie');
  });
  it('hegemonia połączona z cyklem waluty rezerwowej', () => {
    const w = WAVES.find((x) => x.id === 'modelski')!;
    expect(w.name).toContain('waluta rezerwowa');
    expect(w.what).toContain('1944');
  });
  it('ceny domów po inflacji', () => {
    const cs = ser(60, (i) => 100 + i, MONTH, Date.UTC(2018, 0, 1));
    const cpi = ser(60, (i) => 100 * Math.pow(1.03, i), MONTH, Date.UTC(2018, 0, 1));
    const r = realHomePrices(cs, cpi)!;
    expect(r.nominalFromPeak).toBeCloseTo(0);
    expect(r.fromPeak).toBeLessThan(0);
  });
  it('PPI a bazowa PCE', () => {
    const ppi = ser(30, (i) => 100 * Math.pow(1.004, i), MONTH, Date.UTC(2020, 0, 1));
    const pce = ser(30, (i) => 100 * Math.pow(1.002, i), MONTH, Date.UTC(2020, 0, 1));
    const p = ppiPressure(ppi, pce)!;
    expect(p.gap).toBeGreaterThan(2);
  });
});

describe('makro: krzywe świata, SOMA, dolar, zmienność', () => {
  it('spread 10Y–3M dla Niemiec i UK', () => {
    const m = (v: number) => ser(30, () => v, MONTH, Date.UTC(2023, 0, 1));
    const data: Record<string, Point[]> = { IRLTLT01DEM156N: m(2.5), IR3TIB01DEM156N: m(3.0), IRLTLT01GBM156N: m(4.5), IR3TIB01GBM156N: m(4.0) };
    const w = worldSpreads((id) => data[id]);
    expect(w[0].now).toBeCloseTo(-0.5);
    expect(w[0].invMonths).toBe(24);
    expect(w[1].now).toBeCloseTo(0.5);
  });
  it('udział Fed w długu', () => {
    const debt = ser(8, () => 36_000_000, 91 * DAY, Date.UTC(2024, 0, 1));
    const tr = ser(100, () => 4_200_000, 7 * DAY, Date.UTC(2023, 11, 1));
    const s = somaShare(tr, debt);
    expect(s[0][1]).toBeCloseTo(11.67, 1);
  });
  it('siła nabywcza dolara', () => {
    const cpi = [[Date.UTC(1913, 0, 1), 10], [Date.UTC(2026, 0, 1), 320]] as Point[];
    expect(dollarLoss(cpi, Date.UTC(1913, 0, 1))).toBeCloseTo(0.96875);
    expect(dollarPower(cpi)[1][1]).toBeCloseTo(3.125);
  });
  it('zmienność roczna', () => {
    const flat = ser(40, () => 100);
    expect(realizedVol(flat)).toBe(0);
    expect(realizedVol(ser(10, () => 1))).toBeNull();
  });
});

describe('Dno i szczyt oraz alerty: nowe warunki', () => {
  it('MRI w dolnym decylu spełnia warunek dna, w górnym szczytu', () => {
    const b = bottomWatch({ now: Date.now(), mri: { last: 0.05, q10: 0.1, q90: 0.9 } });
    expect(b.items.find((x) => x.label.startsWith('Mean Reversion'))?.ok).toBe(true);
    const t = topWatch({ now: Date.now(), mri: { last: 0.95, q10: 0.1, q90: 0.9 } });
    expect(t.items.find((x) => x.label.startsWith('Mean Reversion'))?.ok).toBe(true);
  });
  it('alerty: MRI, True Market Mean, stablecoiny', () => {
    const a = buildAlerts({ mri: { last: 0.05, q10: 0.1, q90: 0.9 }, tmmGap: 0.01, stableOff: true });
    expect(a.map((x) => x.text).join(' ')).toMatch(/Mean Reversion.*True Market Mean.*stablecoinów/);
  });
});

describe('pobieranie FRED partiami', () => {
  it('pool nie przekracza limitu równoległych zadań i wykonuje wszystkie', async () => {
    const { pool } = await import('../src/core/macroData');
    let now = 0, max = 0, done = 0;
    await pool(Array.from({ length: 20 }, (_, i) => i), 6, async () => {
      now++; max = Math.max(max, now);
      await new Promise((r) => setTimeout(r, 2));
      now--; done++;
    });
    expect(max).toBeLessThanOrEqual(6);
    expect(done).toBe(20);
  });
});
