/**
 * Dodatkowe darmowe dane bez klucza:
 * - historia hashrate z mempool.space (/api/v1/mining/hashrate/3y) → Hash Ribbons,
 * - podaż stablecoinów z DefiLlama (stablecoins.llama.fi/stablecoincharts/all) → „sucha amunicja” rynku krypto.
 * Cache 12 h, przy błędzie zostaje ostatni zapis.
 */
import type { Point } from '../math/stats';
import { fetchWithTimeout } from './dataClient';

export interface Cached { at: number; pts: Point[] }

export function parseHashrate(j: unknown): Point[] {
  const h = (j as { hashrates?: Array<{ timestamp: number; avgHashrate: number }> })?.hashrates ?? [];
  return h.map((x) => [Number(x.timestamp) * 1000, Number(x.avgHashrate) / 1e18] as Point).filter((p) => p[0] > 0 && p[1] > 0);
}

export function parseStables(j: unknown): Point[] {
  const a = Array.isArray(j) ? (j as Array<{ date: string | number; totalCirculatingUSD?: { peggedUSD?: number }; totalCirculating?: { peggedUSD?: number } }>) : [];
  return a
    .map((x) => [Number(x.date) * 1000, Number(x.totalCirculatingUSD?.peggedUSD ?? x.totalCirculating?.peggedUSD) / 1e9] as Point)
    .filter((p) => p[0] > 0 && p[1] > 0);
}

function cached(key: string): Cached | null {
  try {
    const r = localStorage.getItem(key);
    return r ? (JSON.parse(r) as Cached) : null;
  } catch {
    return null;
  }
}

async function load(key: string, url: string, parse: (j: unknown) => Point[]): Promise<Cached | null> {
  const c = cached(key);
  if (c && Date.now() - c.at < 12 * 3600_000) return c;
  try {
    const j = await (await fetchWithTimeout(url, 15000)).json();
    const pts = parse(j);
    if (!pts.length) return c;
    const d = { at: Date.now(), pts };
    try {
      localStorage.setItem(key, JSON.stringify(d));
    } catch {
      /* brak miejsca */
    }
    return d;
  } catch {
    return c;
  }
}

export const loadHashrate = (): Promise<Cached | null> => load('cm_hash_v1', 'https://mempool.space/api/v1/mining/hashrate/3y', parseHashrate);
export const loadStables = (): Promise<Cached | null> => load('cm_stab_v1', 'https://stablecoins.llama.fi/stablecoincharts/all', parseStables);
export const cachedHashrate = (): Cached | null => cached('cm_hash_v1');
export const cachedStables = (): Cached | null => cached('cm_stab_v1');
