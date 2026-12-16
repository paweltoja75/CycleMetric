import { valueAt, type Point } from './stats';

/**
 * Raport miesięczny: zmiany w wybranym miesiącu kalendarzowym, policzone z prawdziwych serii.
 * Każda pozycja ma wartość na początek i koniec okresu (ostatni odczyt nie późniejszy niż data).
 */
export interface MonthRange { from: number; to: number; label: string; partial: boolean }

const MON = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

/** offset 0 = bieżący miesiąc do dziś, 1 = poprzedni pełny miesiąc itd. */
export function monthRange(offset: number, now = Date.now()): MonthRange {
  const d = new Date(now);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() - offset;
  const from = Date.UTC(y, m, 1) - 1; // zamknięcie ostatniego dnia poprzedniego miesiąca
  const end = Date.UTC(y, m + 1, 1) - 1;
  const md = new Date(Date.UTC(y, m, 1));
  return { from, to: Math.min(end, now), label: `${MON[md.getUTCMonth()]} ${md.getUTCFullYear()}`, partial: end > now };
}

export interface Change { a: number | null; b: number | null; pct: number | null; diff: number | null }

export function change(s: Point[] | undefined, r: MonthRange): Change {
  if (!s?.length) return { a: null, b: null, pct: null, diff: null };
  const a = valueAt(s, r.from), b = valueAt(s, r.to);
  return { a, b, pct: a && b != null ? (b / a - 1) * 100 : null, diff: a != null && b != null ? b - a : null };
}

/** Najwyższe i najniższe zamknięcie w miesiącu. */
export function hiLo(s: Point[], r: MonthRange): { hi: number; lo: number } | null {
  const w = s.filter(([t]) => t > r.from && t <= r.to);
  if (!w.length) return null;
  return { hi: Math.max(...w.map((p) => p[1])), lo: Math.min(...w.map((p) => p[1])) };
}
