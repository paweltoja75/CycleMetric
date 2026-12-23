import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Point } from '../src/math/stats';
import type { MacroBundle } from '../src/core/macroData';
import { releasePush, pushLabel, stanceAt, stanceZone, typicalPub } from '../src/math/policyStance';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
const { allEvents, forecastOf, parseForecast, readingNum, rememberGdp } = await import('../src/features/macro/events');
const { parseFeed } = await import('../src/core/macroForecast');
const { releasePending } = await import('../src/core/macroData');

const months = (n: number, f: (i: number) => number, y = 2024): Point[] => Array.from({ length: n }, (_, i) => [Date.UTC(y, i, 1), f(i)]);
/** Gospodarka o stałej inflacji `inf` przyspieszającej o `acc`, z krokiem stóp `rate`. */
function world(inf: number, acc: number, jobs: number, unemp: number, rate: number): Record<string, Point[]> {
  let idx = 100;
  const price = months(30, (i) => (idx *= 1 + (inf + acc * i) / 1200));
  return {
    PCEPILFE: price, CPILFESL: price, CPIAUCSL: price, PPIFIS: price, CES0500000003: price,
    PAYEMS: months(30, (i) => 150000 + jobs * i), UNRATE: months(30, (i) => 4 + unemp * i),
    DFEDTARU: months(30, (i) => 4 + rate * i),
  };
}
const T = Date.UTC(2026, 5, 20);

describe('licznik jastrząb–gołąb', () => {
  it('drożyzna, mocna praca i podwyżki = jastrząb; odwrotnie = gołąb', () => {
    const hawk = world(4, 0.15, 250, -0.1, 0.15), dove = world(1, -0.05, -50, 0.12, -0.15);
    expect(stanceAt((k) => hawk[k], T)!.score).toBeLessThan(20);
    expect(stanceAt((k) => dove[k], T)!.score).toBeGreaterThan(80);
  });
  it('bez wystarczających danych nie pokazuje liczby', () => {
    expect(stanceAt(() => undefined, T)).toBeNull();
    const w = world(4, 0, 100, 0, 0);
    expect(stanceAt((k) => (k === 'DFEDTARU' ? w[k] : undefined), T)).toBeNull();
  });
  it('nie zagląda w przyszłość: odczyt liczy się od dnia publikacji', () => {
    const w = world(2, 0, 100, 0, 0);
    const spiked = { ...w, CPILFESL: w.CPILFESL.map((p, i) => (i === 28 ? [p[0], p[1] * 1.03] : p) as Point).slice(0, 29) };
    const pub = typicalPub('ccpi', spiked.CPILFESL[28][0]);
    const before = stanceAt((k) => spiked[k as keyof typeof spiked], pub - 3600_000)!;
    const after = stanceAt((k) => spiked[k as keyof typeof spiked], pub + 3600_000)!;
    expect(after.parts.find((p) => p.kind === 'ccpi')!.push!).toBeGreaterThan(before.parts.find((p) => p.kind === 'ccpi')!.push!);
  });
  it('strefy i ocena publikacji', () => {
    expect(stanceZone(10).name).toBe('Mocno jastrzębia');
    expect(stanceZone(50).name).toBe('Neutralna');
    expect(stanceZone(90).name).toBe('Mocno gołębia');
    // inflacja spadła, ale mniej niż oczekiwano: prognoza przeważa
    expect(releasePush('pce', 2.9, 3.0, 2.6)!).toBeGreaterThan(0.3);
    expect(pushLabel(releasePush('nfp', 20, 150, null)!).text).toBe('gołębie');
    expect(releasePush('fomc', 4.25, 4, 4.25)).toBe(1);
    expect(releasePush('cpi', 3, null, null)).toBeNull();
  });
});

describe('nowe dane: bezrobocie, zasiłki, sprzedaż, płace', () => {
  it('wyższe bezrobocie i więcej zasiłków to gołąb', () => {
    expect(releasePush('unrate', 4.3, 4.1, null)!).toBeLessThan(-0.5);
    expect(releasePush('claims', 240, 200, 205)!).toBeLessThan(-0.5);
    expect(releasePush('retail', 0.9, 0.2, 0.3)!).toBeGreaterThan(0.5);
  });
  it('odczyty w swoich jednostkach', () => {
    const at = (id: string) => allEvents().find((e) => e.id === id)!;
    const s = (pts: Point[]) => ({ ok: true, fetchedAt: 1, pts });
    const m: MacroBundle = {
      ICSA: s([[Date.UTC(2026, 11, 5), 195000], [Date.UTC(2026, 11, 12), 181000]]),
      RSAFS: s([[Date.UTC(2026, 8, 1), 100], [Date.UTC(2026, 9, 1), 101], [Date.UTC(2026, 10, 1), 102.01]]),
      UNRATE: s([[Date.UTC(2026, 9, 1), 4.1], [Date.UTC(2026, 10, 1), 4]]),
    };
    const now = Date.UTC(2026, 11, 20);
    expect(readingNum(at('claims-2026-12-17'), m, now)).toEqual({ prev: 195, actual: 181 });
    expect(readingNum(at('unrate-2026-12-04'), m, now)).toEqual({ prev: 4.1, actual: 4 });
    expect(readingNum(at('retail-2026-12-16'), m, now).actual).toBeCloseTo(1);
  });
  it('zasiłki są co tydzień, ze zmianą na środę przy święcie', () => {
    const ids = allEvents().map((e) => e.id);
    for (const d of ['2026-12-23', '2027-01-07', '2027-11-24']) expect(ids).toContain(`claims-${d}`);
    expect(ids).not.toContain('claims-2026-12-24');
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('odczyty i prognozy', () => {
  beforeEach(() => store.clear());
  const gdp = allEvents().find((e) => e.id === 'gdp-2026-12-23')!;
  const bundle = (v: number, fetchedAt: number): MacroBundle => ({ A191RL1Q225SBEA: { ok: true, fetchedAt, pts: [[Date.UTC(2026, 3, 1), 2.2], [Date.UTC(2026, 6, 1), v]] } });

  it('rewizja PKB: stary szacunek to „poprzednio”, a nie nowy odczyt', () => {
    const b = bundle(4.3, gdp.t - 3600_000);
    rememberGdp(b, gdp.t - 1800_000);
    expect(readingNum(gdp, b, gdp.t - 1000)).toEqual({ prev: 4.3, actual: null });
    expect(readingNum(gdp, b, gdp.t + 60_000)).toEqual({ prev: 4.3, actual: null });
    expect(readingNum(gdp, bundle(4.4, gdp.t + 3600_000), gdp.t + 3700_000)).toEqual({ prev: 4.3, actual: 4.4 });
    expect(readingNum(gdp, bundle(4.3, gdp.t + 2 * 86_400_000), gdp.t + 3 * 86_400_000)).toEqual({ prev: 4.3, actual: 4.3 });
  });
  it('własna prognoza ma pierwszeństwo, GDPNow tylko dla pierwszego odczytu', () => {
    const adv = allEvents().find((e) => e.id === 'gdp-2027-01-28')!;
    const m: MacroBundle = { GDPNOW: { ok: true, fetchedAt: 1, pts: [[Date.UTC(2026, 6, 1), 3.3], [Date.UTC(2026, 9, 1), 1.5]] } };
    expect(forecastOf(adv, m)).toEqual({ value: 1.5, src: 'GDPNow' });
    expect(forecastOf(gdp, m)).toBeNull();
    store.set('cm_forecasts_v1', JSON.stringify({ [adv.id]: '2,1%' }));
    expect(forecastOf(adv, m)).toEqual({ value: 2.1, src: 'Twoja' });
    expect(parseForecast('−20 tys.')).toBe(-20);
    expect(parseForecast('')).toBeNull();
  });
  it('plik prognoz: tylko poprawne wpisy', () => {
    expect(parseFeed({ items: { a: { f: 0.2, p: null, u: 'mm' }, b: { f: 1, u: 'zł' }, c: null } })).toEqual({ a: { f: 0.2, p: null, u: 'mm' } });
    expect(parseFeed(null)).toEqual({});
  });
  it('po publikacji odświeża dotknięte serie szybciej', () => {
    expect(releasePending('PCEPILFE', gdp.t - 3600_000, gdp.t + 10 * 60_000)).toBe(true);
    expect(releasePending('PCEPILFE', gdp.t + 7 * 3600_000, gdp.t + 8 * 3600_000)).toBe(false);
    expect(releasePending('WALCL', gdp.t - 3600_000, gdp.t + 10 * 60_000)).toBe(false);
  });
});
