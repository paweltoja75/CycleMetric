/**
 * Oprocentowanie stablecoinów (sugestie #263.1, #263.3, #263.5): stawka dla wpłacających USDC i USDT w Aave v3
 * na Ethereum, historia z DefiLlama (yields.llama.fi, bez klucza). To stopa rynkowa, zmienna z dnia na dzień.
 * Giełdy (np. Coinbase) nie udostępniają stawek nagród w publicznym API, więc swoją wpisujesz w kalkulatorze.
 */
import { fetchWithTimeout } from './dataClient';
import type { Point } from '../math/stats';
import { packPts, unpackPts, type Packed } from './packPts';

const KEY = 'cm_sty_v1';
const TTL = 12 * 3600_000;
const DAY = 86_400_000;
const POOLS = { USDC: 'aa70268e-4b52-42bf-a116-608b370f9501', USDT: 'f981a304-bb6c-45b8-b0c5-fd2f515ad23a' } as const;
export type StableId = keyof typeof POOLS;
export type StableYields = Partial<Record<StableId, Point[]>>;

export function parseYield(j: unknown): Point[] {
  const a = (j as { data?: Array<{ timestamp?: string; apyBase?: number | null; apy?: number | null }> })?.data ?? [];
  return a.map((x) => [Math.floor(Date.parse(x.timestamp ?? '') / DAY) * DAY, Number(x.apyBase ?? x.apy ?? NaN)] as Point)
    .filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v) && v >= 0);
}

/** Średnia z 7 dni, co tydzień plus ostatni dzień: stawka potrafi skoczyć na kilka godzin, a cache ma być lekki. */
export function weeklyYield(p: Point[]): Point[] {
  const out: Point[] = [];
  for (let i = p.length - 1; i >= 6; i -= 7) {
    const w = p.slice(i - 6, i + 1);
    out.push([p[i][0], +(w.reduce((s, x) => s + x[1], 0) / w.length).toFixed(3)]);
  }
  return out.reverse();
}

interface Stored { at: number; s: Partial<Record<StableId, Packed>> }
const read = (): Stored | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') as Stored | null; } catch { return null; } };
let mem: StableYields | null = null;

export function cachedStableYield(): StableYields {
  if (mem) return mem;
  const c = read();
  return (mem = c ? Object.fromEntries(Object.entries(c.s).map(([k, v]) => [k, unpackPts(v)])) : {});
}

let inflight: Promise<StableYields> | null = null;
export function loadStableYield(): Promise<StableYields> {
  const c = read();
  if (c && Date.now() - c.at < TTL) return Promise.resolve(cachedStableYield());
  inflight ??= (async () => {
    const got = await Promise.all((Object.keys(POOLS) as StableId[]).map(async (k): Promise<[StableId, Point[]]> => {
      try { return [k, weeklyYield(parseYield(await (await fetchWithTimeout(`https://yields.llama.fi/chart/${POOLS[k]}`, 15000)).json()))]; } catch { return [k, []]; }
    }));
    const ok = got.filter(([, p]) => p.length);
    if (!ok.length) return cachedStableYield();
    mem = { ...cachedStableYield(), ...Object.fromEntries(ok) };
    const s = Object.fromEntries(Object.entries(mem).map(([k, p]) => [k, packPts(p)]));
    try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), s })); } catch { /* brak miejsca */ }
    return mem;
  })().finally(() => { inflight = null; });
  return inflight;
}
