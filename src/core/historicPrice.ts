/**
 * Cena aktywa w danym dniu (zamknięcie dnia UTC), do podpowiedzi w formularzu zakupu.
 * BTC: z historii dziennej, którą aplikacja już ma (Bitstamp 2011–2017 + Binance).
 * Inne: darmowe świece dzienne Binance (para XXXUSDT), bez klucza.
 */
import { fetchWithTimeout } from './dataClient';
import { getData } from './store';

const DAY = 86_400_000;
const STABLE = ['USDT', 'USDC', 'FDUSD', 'DAI', 'USD', 'BUSD', 'TUSD'];

/** Zamknięcie dnia z listy [czas, cena]: ten dzień albo najbliższy wcześniejszy (do 4 dni wstecz). */
export function closeOnDay(points: Array<[number, number]>, dayMs: number): number | null {
  let lo = 0;
  let hi = points.length - 1;
  let best = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (points[m][0] < dayMs + DAY) {
      best = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  if (best < 0 || dayMs - points[best][0] > 4 * DAY) return null;
  return points[best][1];
}

const memo = new Map<string, number | null>();

export interface HistPrice {
  p: number;
  src: string;
}

export async function priceOnDate(asset: string, date: string): Promise<HistPrice | null> {
  const a = asset.toUpperCase();
  if (STABLE.includes(a)) return { p: 1, src: 'stablecoin' };
  const dayMs = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(dayMs)) return null;
  if (dayMs + DAY > Date.now()) {
    const px = window.__CM_PX__?.()[a];
    return px ? { p: px, src: 'cena teraz' } : null;
  }
  if (a === 'BTC') {
    const v = closeOnDay(getData().closes as Array<[number, number]>, dayMs);
    if (v != null) return { p: v, src: 'zamknięcie dnia' };
  }
  const key = a + date;
  if (!memo.has(key)) {
    try {
      const r = await fetchWithTimeout(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(a)}USDT&interval=1d&startTime=${dayMs}&limit=1`);
      const raw = (await r.json()) as unknown[][];
      const k = Array.isArray(raw) ? raw[0] : null;
      memo.set(key, k && Number(k[0]) === dayMs ? Number(k[4]) : null);
    } catch {
      return null; // bez zapamiętania: spróbujemy ponownie
    }
  }
  const v = memo.get(key);
  return v ? { p: v, src: 'zamknięcie dnia, Binance' } : null;
}
