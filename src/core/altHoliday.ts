/**
 * Dzienna historia dużych altcoinów z Binance do okna świątecznego (sugestia #314.1). Pobierana dopiero po wybraniu
 * altcoina i trzymana tylko w pamięci, bo pełna historia kilku monet zajęłaby za dużo miejsca w telefonie.
 */
import type { Point } from '../math/stats';
import { klinesPaged } from './pairData';

export const HOLIDAY_ALTS = ['ETH', 'BNB', 'XRP', 'SOL', 'DOGE', 'ADA', 'LTC', 'LINK', 'TRX', 'AVAX'] as const;
const mem = new Map<string, Point[]>();
const inflight = new Map<string, Promise<Point[]>>();

export const altDaily = (sym: string): Point[] => mem.get(sym) ?? [];
export function loadAltDaily(sym: string): Promise<Point[]> {
  if (mem.has(sym)) return Promise.resolve(mem.get(sym)!);
  let p = inflight.get(sym);
  if (!p) {
    p = klinesPaged(sym + 'USDT', '1d', 5)
      .then((r) => { const c = r.map((k) => [k[0], k[4]] as Point); if (c.length) mem.set(sym, c); return c; })
      .catch(() => [] as Point[])
      .finally(() => inflight.delete(sym));
    inflight.set(sym, p);
  }
  return p;
}
