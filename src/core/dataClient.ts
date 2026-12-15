/**
 * Realne źródło notowań BTC/USD (spec. V1, sekcja 6): publiczne API Binance,
 * bez klucza, z timeoutem i lokalnym cache (instant-boot).
 */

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
}

const API = 'https://api.binance.com/api/v3';
const CACHE_KEY = 'cm_market_cache_v1';
export const TRACKED_ASSETS = ['BTC', 'ETH', 'SOL', 'LINK', 'XRP', 'ADA', 'DOGE', 'AVAX'];

export async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(timer);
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

export async function fetchMarketSnapshot(): Promise<MarketSnapshot> {
  const [weekly, daily, p] = await Promise.all([fetchKlines('1w', 500), fetchKlines('1d', 365), fetchPrices()]);
  if (weekly.length < 100 || daily.length < 365) throw new Error('Za mało świec');
  return { weekly, daily, prices: p.prices, change24hPct: p.change24hPct, fetchedAt: Date.now() };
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
