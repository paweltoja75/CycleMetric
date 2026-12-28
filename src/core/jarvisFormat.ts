/** Wspólny format danych dla JARVISA (ten sam we wszystkich aplikacjach Saz, nie zmieniaj go). */
import type { Point } from '../math/stats';

export interface JvItem { id: string; name: string; value: string; unit: string; updated: string; note: string }
export interface JvSnapshot { schema: 1; app: 'CycleMetric'; updated: string; items: JvItem[] }
export interface JvSeries { schema: 1; app: 'CycleMetric'; id: string; name: string; unit: string; updated: string; note: string; points: Array<[string, number]> }

export const MAX_ITEMS = 100;
export const MAX_BYTES = 64 * 1024;
export const MAX_POINTS = 400;
const DAY = 86_400_000;
const DAILY_TAIL = 90;

export const iso = (t: number): string => new Date(t).toISOString().slice(0, 19) + 'Z';
export const day = (t: number): string => new Date(t).toISOString().slice(0, 10);
/** Tylko zwykły tekst: bez znaczników HTML i encji. */
export const plain = (s: string): string => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Jeden punkt na dzień (ostatni odczyt dnia), rosnąco, tylko prawdziwe liczby. */
export function daily(pts: Point[]): Point[] {
  const m = new Map<number, Point>();
  for (const [t, v] of pts) if (Number.isFinite(t) && Number.isFinite(v) && Math.abs(t) < 8e15) m.set(Math.floor(t / DAY), [t, v]);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, p]) => p);
}

/**
 * Rozrzedza długą historię do `max` punktów. Ostatnie 90 dni zostają dzień po dniu, a ze starszych każdy kawałek
 * czasu oddaje swój najniższy i najwyższy punkt, więc największe szczyty i dołki zawsze zostają.
 */
export function thin(input: Point[], max = MAX_POINTS): Point[] {
  const p = daily(input);
  if (p.length <= max) return p;
  const edge = p[p.length - 1][0] - DAILY_TAIL * DAY;
  let cut = p.findIndex(([t]) => t >= edge);
  if (cut < 1) cut = 1;
  const tail = p.slice(cut), head = p.slice(1, cut);
  const buckets = Math.max(1, Math.floor((max - tail.length - 1) / 2));
  const out: Point[] = [p[0]];
  for (let b = 0; b < buckets; b++) {
    const s = head.slice(Math.floor((b * head.length) / buckets), Math.floor(((b + 1) * head.length) / buckets));
    if (!s.length) continue;
    let lo = s[0], hi = s[0];
    for (const x of s) { if (x[1] < lo[1]) lo = x; if (x[1] > hi[1]) hi = x; }
    out.push(...(lo === hi ? [lo] : lo[0] < hi[0] ? [lo, hi] : [hi, lo]));
  }
  return [...out, ...tail];
}

/** Zaokrągla do 6 cyfr znaczących: wykres tego nie widzi, a plik jest mniejszy. */
const num = (v: number): number => Number(v.toPrecision(6));

export function packSeries(id: string, name: string, unit: string, note: string, pts: Point[], now = Date.now()): JvSeries | null {
  const p = thin(pts);
  if (!p.length) return null;
  // seria może sięgać w przyszłość (np. pasma, terminy umów): czas danych to najpóźniej dziś
  const past = p.filter(([t]) => t <= now).at(-1)?.[0] ?? p[0][0];
  return { schema: 1, app: 'CycleMetric', id, name, unit, updated: iso(Math.min(now, past)), note, points: p.map(([t, v]) => [day(t), num(v)]) };
}
