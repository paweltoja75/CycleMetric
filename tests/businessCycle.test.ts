import { describe, expect, it } from 'vitest';
import { assetTurn, claimsSignal, clockAt, curveState, sahmSeries } from '../src/math/businessCycle';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const M = (i: number): number => Date.UTC(2020, i, 1);
const monthly = (vals: number[]): Point[] => vals.map((v, i) => [M(i), v]);
const weekly = (vals: number[]): Point[] => vals.map((v, i) => [Date.UTC(2020, 0, 1) + i * 7 * DAY, v]);

describe('reguła Sahm', () => {
  it('płaskie bezrobocie = 0', () => {
    const s = sahmSeries(monthly(Array(20).fill(4)));
    expect(s.length).toBeGreaterThan(0);
    expect(s[s.length - 1][1]).toBeCloseTo(0);
  });
  it('wzrost bezrobocia o 1 pp wyzwala regułę', () => {
    const s = sahmSeries(monthly([...Array(15).fill(4), 4.5, 5, 5]));
    expect(s[s.length - 1][1]).toBeGreaterThanOrEqual(0.5);
  });
});

describe('wnioski o zasiłek', () => {
  it('rosnące wnioski: trend up i daleko nad dołkiem', () => {
    const c = claimsSignal(weekly([...Array(50).fill(200_000), ...Array(10).fill(280_000)]))!;
    expect(c.trend).toBe('up');
    expect(c.vsLow).toBeGreaterThan(20);
  });
  it('za mało danych = null', () => expect(claimsSignal(weekly([1, 2, 3]))).toBeNull());
});

describe('krzywa', () => {
  it('odwrócona teraz', () => expect(curveState([[0, 0.5], [DAY, -0.2]])!.phase).toBe('inverted'));
  it('powrót nad zero po odwróceniu', () => {
    const c: Point[] = Array.from({ length: 400 }, (_, i) => [i * DAY, i < 300 ? -0.5 : 0.3]);
    const s = curveState(c)!;
    expect(s.phase).toBe('steepening');
    expect(s.invertedDays).toBe(300);
  });
});

describe('zegar koniunktury', () => {
  it('spadające bezrobocie i słabnąca inflacja = ożywienie', () => {
    const ur = monthly(Array.from({ length: 30 }, (_, i) => 8 - i * 0.1));
    const cpi = monthly(Array.from({ length: 30 }, (_, i) => 100 * Math.pow(1.004 - i * 0.0001, i)));
    const p = clockAt(M(29), ur, [], cpi)!;
    expect(p.growth).toBeGreaterThan(0);
    expect(p.infl).toBeLessThan(0);
    expect(p.phase).toBe('recovery');
  });
  it('rosnące bezrobocie i przyspieszająca inflacja = stagflacja', () => {
    const ur = monthly(Array.from({ length: 30 }, (_, i) => 3 + i * 0.1));
    let v = 100;
    const cpi = monthly(Array.from({ length: 30 }, (_, i) => (v *= 1 + 0.001 + i * 0.0002)));
    expect(clockAt(M(29), ur, [], cpi)!.phase).toBe('stagflation');
  });
});

describe('kolejność dołków', () => {
  it('dołek sprzed 100 dni i +30% = odbiło', () => {
    const s: Point[] = Array.from({ length: 300 }, (_, i) => [i * DAY, i < 200 ? 100 - i * 0.25 : 50 + (i - 200) * 0.2]);
    const t = assetTurn(s)!;
    expect(t.turned).toBe(true);
    expect(t.daysSinceLow).toBe(99);
  });
  it('świeży dołek = bez potwierdzenia', () => {
    const s: Point[] = Array.from({ length: 300 }, (_, i) => [i * DAY, 100 - i * 0.2]);
    expect(assetTurn(s)!.turned).toBe(false);
  });
});

import { monthGrid } from '../src/math/heatmap';
describe('mapa cieplna', () => {
  const s: Point[] = Array.from({ length: 90 }, (_, i) => [Date.UTC(2024, 0, 1) + i * DAY, i < 31 ? 100 : i < 60 ? 110 : 99]);
  it('średnia miesięczna', () => {
    const g = monthGrid(s, 'avg');
    expect(g[0].year).toBe(2024);
    expect(g[0].cells[0]).toBe(100);
    expect(g[0].cells[11]).toBeNull();
  });
  it('zwrot miesięczny', () => {
    const g = monthGrid(s, 'ret');
    expect(g[0].cells[0]).toBeNull();
    expect(g[0].cells[1]).toBeCloseTo(10);
    expect(g[0].cells[2]).toBeCloseTo(-10);
  });
});

import { goalRows, yearsToPrice } from '../src/math/goals';
describe('cele', () => {
  const now = Date.UTC(2026, 11, 15);
  it('scenariusze rosną z czasem i są uporządkowane', () => {
    const r = goalRows(1, 0, 0.4, 6, [5, 10], now);
    expect(r[1].base).toBeGreaterThan(r[0].base);
    expect(r[0].low).toBeLessThan(r[0].base);
    expect(r[0].high).toBeGreaterThan(r[0].base);
  });
  it('DCA dokłada BTC i kapitał', () => {
    const r = goalRows(0, 100, 0.4, 6, [5], now)[0];
    expect(r.invested).toBe(6000);
    expect(r.qty).toBeGreaterThan(0);
  });
  it('lata do celu', () => {
    expect(yearsToPrice(1, now)).toBeNull();
    expect(yearsToPrice(1e6, now)!).toBeGreaterThan(1);
  });
});
