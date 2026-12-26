/**
 * Baza kontraktów CME (sugestia #288.2): godzinowe notowania najbliższego kontraktu (BTC=F) i BTC-USD z Yahoo Finance, bez klucza.
 * Godziny muszą być te same, bo różnica cen z różnych pór dnia byłaby większa niż sama baza. Zapisujemy tylko wynik dzienny.
 */
import { cmeBasis } from '../math/signals2612';
import type { Point } from '../math/stats';
import { fetchWithTimeout } from './dataClient';
import { parseYahoo } from './equityData';

const KEY = 'cm_cmebasis_v1';
const TTL = 12 * 3600_000;
interface Cached { at: number; pts: Point[] }

export function cachedBasis(): Cached | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as Cached | null; } catch { return null; }
}

let inflight: Promise<Cached | null> | null = null;
export function loadBasis(now = Date.now()): Promise<Cached | null> {
  const c = cachedBasis();
  if (c && now - c.at < TTL) return Promise.resolve(c);
  inflight ??= (async () => {
    try {
      const hourly = async (sym: string): Promise<Point[]> => parseYahoo(await (await fetchWithTimeout(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=${Math.floor(now / 1000) - 700 * 86_400}&period2=${Math.floor(now / 1000)}&interval=1h`, 20000)).json(), true);
      const [f, s] = await Promise.all([hourly('BTC=F'), hourly('BTC-USD')]);
      const pts = cmeBasis(f, s).map(([t, v]) => [t, +v.toFixed(2)] as Point);
      if (pts.length < 20) return c;
      const out = { at: now, pts };
      try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* brak miejsca */ }
      return out;
    } catch { return c; }
  })().finally(() => { inflight = null; });
  return inflight;
}
