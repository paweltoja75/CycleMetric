/**
 * Dzienny obrót BTC ze wszystkich giełd (USD), z publicznego data-api CoinMarketCap (jak globalHistory.ts).
 * Służy tylko do potwierdzenia skoków wolumenu z jednej giełdy: suma zawiera też obrót niskiej jakości.
 */
import { fetchWithTimeout } from './dataClient';
import type { Point } from '../math/stats';

const KEY = 'cm_aggvol_v1';
const TTL = 12 * 3600_000;
const DAY = 86_400_000;

export function parseCmcVolume(j: unknown): Point[] {
  const q = (j as { data?: { quotes?: Array<{ timeOpen?: string; quote?: { volume?: number } }> } })?.data?.quotes;
  if (!Array.isArray(q)) return [];
  return q.map((x) => [Date.parse(x.timeOpen ?? ''), Number(x.quote?.volume)] as Point).filter(([t, v]) => Number.isFinite(t) && v > 0).sort((a, b) => a[0] - b[0]);
}

export function cachedAggVolume(): Point[] {
  try { return (JSON.parse(localStorage.getItem(KEY) || 'null') as { pts: Point[] } | null)?.pts ?? []; } catch { return []; }
}

export async function loadAggVolume(): Promise<Point[]> {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; pts: Point[] } | null;
    if (c && Date.now() - c.at < TTL) return c.pts;
  } catch { /* brak zapisu */ }
  try {
    const now = Date.now(), s = (t: number) => Math.floor(t / 1000);
    const pts = parseCmcVolume(await (await fetchWithTimeout(`https://api.coinmarketcap.com/data-api/v3/cryptocurrency/historical?id=1&convertId=2781&interval=1d&timeStart=${s(now - 400 * DAY)}&timeEnd=${s(now)}`, 15000)).json());
    if (pts.length < 150) return cachedAggVolume();
    localStorage.setItem(KEY, JSON.stringify({ at: now, pts }));
    return pts;
  } catch { return cachedAggVolume(); }
}
