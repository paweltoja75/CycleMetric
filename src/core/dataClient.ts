/**
 * Realne źródło notowań BTC/USD (spec. V1, sekcja 6): publiczne API Binance,
 * bez klucza, z timeoutem i lokalnym cache (instant-boot).
 */
import { fetchEarlyDaily } from './history';

/** Świeca używana przez silniki w folderze math. */
export interface OhlcCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closed: boolean;
}

/** [czas otwarcia ms, open, high, low, close, wolumen] */
export type Kline = [number, number, number, number, number, number];

export interface MarketSnapshot {
  weekly: Kline[];
  daily: Kline[];
  prices: Record<string, number>;
  change24hPct: number;
  fetchedAt: number;
  /** Dzienna historia sprzed Binance (Bitstamp, 2011–2017), jeśli udało się pobrać. */
  early?: Kline[];
}

const API = 'https://api.binance.com/api/v3';
const CACHE_KEY = 'cm_market_cache_v1';
export const TRACKED_ASSETS = ['BTC', 'ETH', 'SOL', 'LINK', 'XRP', 'ADA', 'DOGE', 'AVAX'];

const SPOT = 'https://api.binance.com/api/v3/';
/** Publiczny mirror danych rynkowych Binance: działa tam, gdzie api.binance.com jest zablokowane (np. USA, część sieci firmowych). */
const SPOT_MIRROR = 'https://data-api.binance.vision/api/v3/';
let spotBlocked = false;

async function fetchOnce(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/** fetch z limitem czasu; zapytania do Binance spot przy blokadzie (451/403/brak sieci) idą do mirrora. */
export async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  if (!url.startsWith(SPOT)) return fetchOnce(url, timeoutMs);
  const alt = SPOT_MIRROR + url.slice(SPOT.length);
  if (spotBlocked) return fetchOnce(alt, timeoutMs);
  try {
    return await fetchOnce(url, timeoutMs);
  } catch (e) {
    const st = (e as { status?: number }).status;
    if (st != null && st !== 451 && st !== 403) throw e; // zwykły błąd zapytania, mirror nie pomoże
    const r = await fetchOnce(alt, timeoutMs);
    spotBlocked = true;
    return r;
  }
}

function parseKlines(raw: unknown): Kline[] {
  if (!Array.isArray(raw)) throw new Error('Nieprawidłowa odpowiedź świec');
  return raw.map((r) => {
    const a = r as unknown[];
    return [Number(a[0]), Number(a[1]), Number(a[2]), Number(a[3]), Number(a[4]), Number(a[5])];
  });
}

export async function fetchKlines(interval: '1w' | '1d', limit: number): Promise<Kline[]> {
  const res = await fetchWithTimeout(`${API}/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`);
  return parseKlines(await res.json());
}

export async function fetchPrices(): Promise<{ prices: Record<string, number>; change24hPct: number }> {
  const symbols = encodeURIComponent(JSON.stringify(TRACKED_ASSETS.map((a) => `${a}USDT`)));
  const res = await fetchWithTimeout(`${API}/ticker/24hr?symbols=${symbols}`);
  const rows = (await res.json()) as Array<{ symbol: string; lastPrice: string; priceChangePercent: string }>;
  const prices: Record<string, number> = {};
  let change24hPct = 0;
  for (const r of rows) {
    const asset = r.symbol.replace(/USDT$/, '');
    const price = Number(r.lastPrice);
    if (Number.isFinite(price) && price > 0) prices[asset] = price;
    if (asset === 'BTC') change24hPct = Number(r.priceChangePercent) || 0;
  }
  return { prices, change24hPct };
}

/** Cała historia dzienna BTC/USDT z Binance (od sierpnia 2017), w paczkach po 1000 świec. */
export async function fetchDailyHistory(): Promise<Kline[]> {
  const out: Kline[] = [];
  let start = Date.UTC(2017, 7, 17);
  for (let guard = 0; guard < 10; guard++) {
    const res = await fetchWithTimeout(`${API}/klines?symbol=BTCUSDT&interval=1d&limit=1000&startTime=${start}`, 10000);
    const rows = parseKlines(await res.json());
    out.push(...rows);
    if (rows.length < 1000) break;
    start = rows[rows.length - 1][0] + 1;
  }
  return out;
}

export async function fetchMarketSnapshot(prevEarly?: Kline[]): Promise<MarketSnapshot> {
  const earlyP = prevEarly?.length
    ? Promise.resolve(prevEarly)
    : fetchEarlyDaily(Date.UTC(2017, 7, 17)).catch(() => undefined);
  const [weekly, daily, p, early] = await Promise.all([fetchKlines('1w', 1000), fetchDailyHistory(), fetchPrices(), earlyP]);
  if (weekly.length < 100 || daily.length < 365) throw new Error('Za mało świec');
  return { weekly, daily, prices: p.prices, change24hPct: p.change24hPct, fetchedAt: Date.now(), early: early?.length ? early : undefined };
}

export function loadCachedSnapshot(): MarketSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw) as MarketSnapshot;
    return Array.isArray(snap.weekly) && Array.isArray(snap.daily) ? snap : null;
  } catch {
    return null;
  }
}

export function saveCachedSnapshot(snap: MarketSnapshot): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snap));
  } catch {
    /* brak miejsca: działamy bez cache */
  }
}

// ------------------------------------------------------- źródła dodatkowe

export interface ExtraData {
  chain?: { height: number; hashrate: number; difficulty: number; fees: number };
  fng?: { value: number; label: string };
  dom?: number;
  etf?: string;
  fred?: Record<string, { v: number; d: string }>;
}

const FNG_PL: Record<string, string> = {
  'Extreme Fear': 'Skrajny strach',
  Fear: 'Strach',
  Neutral: 'Neutralnie',
  Greed: 'Chciwość',
  'Extreme Greed': 'Skrajna chciwość',
};

export const FRED_SERIES = ['DGS10', 'T10Y2Y', 'BAMLH0A0HYM2', 'FEDFUNDS', 'M2SL', 'DTWEXBGS'];

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

export async function fetchExtras(fredKey: string, etfManual: string): Promise<ExtraData> {
  const [chain, fng, dom, fred] = await Promise.all([
    safe(async () => {
      const [h, hr, fees] = await Promise.all([
        fetchWithTimeout('https://mempool.space/api/blocks/tip/height').then((r) => r.text()),
        fetchWithTimeout('https://mempool.space/api/v1/mining/hashrate/3d').then((r) => r.json()),
        fetchWithTimeout('https://mempool.space/api/v1/fees/recommended').then((r) => r.json()),
      ]);
      return {
        height: Number(h),
        hashrate: Number(hr.currentHashrate) / 1e18,
        difficulty: Number(hr.currentDifficulty),
        fees: Number(fees.halfHourFee),
      };
    }),
    safe(async () => {
      const j = await fetchWithTimeout('https://api.alternative.me/fng/?limit=1').then((r) => r.json());
      const d = j.data[0];
      return { value: Number(d.value), label: FNG_PL[d.value_classification] ?? d.value_classification };
    }),
    safe(async () => {
      const j = await fetchWithTimeout('https://api.coingecko.com/api/v3/global').then((r) => r.json());
      return Number(j.data.market_cap_percentage.btc);
    }),
    fredKey
      ? safe(async () => {
          const out: Record<string, { v: number; d: string }> = {};
          await Promise.all(
            FRED_SERIES.map(async (id) => {
              const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${encodeURIComponent(fredKey)}&file_type=json&sort_order=desc&limit=10`;
              const j = await fetchWithTimeout(url).then((r) => r.json());
              const o = (j.observations as Array<{ date: string; value: string }>).find((x) => x.value !== '.');
              if (o) out[id] = { v: Number(o.value), d: o.date.split('-').reverse().join('.') };
            }),
          );
          return Object.keys(out).length ? out : undefined;
        })
      : Promise.resolve(undefined),
  ]);
  return { chain, fng, dom, fred, etf: etfManual || undefined };
}
