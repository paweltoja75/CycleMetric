/** Cykle BTC i kalendarze cykli. Czyste funkcje, bez DOM. */
import type { Point } from './stats';

export const DAY = 86_400_000;

export const HALVINGS: Array<{ t: number; height: number }> = [
  { t: Date.UTC(2012, 10, 28), height: 210_000 },
  { t: Date.UTC(2016, 6, 9), height: 420_000 },
  { t: Date.UTC(2020, 4, 11), height: 630_000 },
  { t: Date.UTC(2024, 3, 20), height: 840_000 },
];
export const NEXT_HALVING_HEIGHT = 1_050_000;
const BLOCK_MS = 600_000;

/** Szacowana data następnego halvingu z bieżącej wysokości bloku (10 min na blok). */
export function nextHalvingEta(height: number | undefined, now = Date.now()): number {
  if (!height || height <= 0) return Date.UTC(2028, 3, 15);
  return now + Math.max(0, NEXT_HALVING_HEIGHT - height) * BLOCK_MS;
}

export type Anchor = 'halving' | 'bottom' | 'top';

export interface Extreme { t: number; p: number }
export interface Cycle {
  label: string;
  halving: number;
  bottomBefore: Extreme | null; // dno przed halvingiem
  top: Extreme | null; // szczyt po halvingu
  bottomAfter: Extreme | null; // dno po szczycie
  complete: boolean; // czy dno po szczycie jest już potwierdzone (minęło okno)
}

function extreme(closes: Point[], from: number, to: number, kind: 'max' | 'min'): Extreme | null {
  let best: Extreme | null = null;
  for (const [t, p] of closes) {
    if (t < from || t > to) continue;
    if (!best || (kind === 'max' ? p > best.p : p < best.p)) best = { t, p };
  }
  return best;
}

/** Wyznacza szczyty i dna każdego cyklu halvingowego z dziennych zamknięć. */
export function detectCycles(closes: Point[], now = Date.now()): Cycle[] {
  if (!closes.length) return [];
  const first = closes[0][0];
  return HALVINGS.map((h, i) => {
    const next = HALVINGS[i + 1]?.t ?? h.t + 1461 * DAY;
    const bottomBefore = first <= h.t - 200 * DAY ? extreme(closes, h.t - 900 * DAY, h.t, 'min') : null;
    const top = extreme(closes, h.t, Math.min(next, h.t + 800 * DAY), 'max');
    const bottomAfter = top ? extreme(closes, top.t, Math.min(top.t + 550 * DAY, next + 400 * DAY), 'min') : null;
    const complete = !!top && now > top.t + 550 * DAY;
    return { label: String(new Date(h.t).getUTCFullYear()), halving: h.t, bottomBefore, top, bottomAfter, complete };
  });
}

export function anchorOf(c: Cycle, a: Anchor): Extreme | null {
  if (a === 'top') return c.top;
  if (a === 'bottom') return c.bottomBefore;
  return { t: c.halving, p: NaN };
}

/** Seria cyklu: [dzień od kotwicy, cena / cena w dniu kotwicy]. */
export function cycleSeries(closes: Point[], c: Cycle, a: Anchor, maxDays = 1500): Point[] {
  const an = anchorOf(c, a);
  if (!an) return [];
  let base = an.p;
  if (!Number.isFinite(base)) {
    const hit = closes.find(([t]) => t >= an.t);
    if (!hit || hit[0] - an.t > 3 * DAY) return [];
    base = hit[1];
  }
  const out: Point[] = [];
  for (const [t, p] of closes) {
    const d = Math.round((t - an.t) / DAY);
    if (d < 0 || d > maxDays) continue;
    out.push([d, p / base]);
  }
  return out;
}

export function lastCompletedStats(cycles: Cycle[]): { halvingToTop: number[]; topToBottom: number[]; drawdown: number[] } {
  const halvingToTop: number[] = [], topToBottom: number[] = [], drawdown: number[] = [];
  for (const c of cycles) {
    if (!c.top || !c.complete) continue;
    halvingToTop.push(Math.round((c.top.t - c.halving) / DAY));
    if (c.bottomAfter) {
      topToBottom.push(Math.round((c.bottomAfter.t - c.top.t) / DAY));
      drawdown.push((c.bottomAfter.p / c.top.p - 1) * 100);
    }
  }
  return { halvingToTop, topToBottom, drawdown };
}

// ---------------------------------------------------------------- Benner

/** Lata z karty Samuela Bennera (1875), w wersji powszechnie przedrukowywanej. Hipoteza, nie prognoza. */
export const BENNER = {
  panic: [1927, 1945, 1965, 1981, 1999, 2019, 2035, 2053],
  good: [1926, 1935, 1945, 1953, 1962, 1972, 1980, 1989, 1999, 2007, 2016, 2026, 2034, 2043, 2053],
  hard: [1924, 1931, 1942, 1951, 1958, 1969, 1978, 1985, 1995, 2005, 2012, 2023, 2032, 2040, 2050],
};

export function bennerPosition(year: number): { now: string; nextGood: number; nextHard: number; nextPanic: number } {
  const nx = (a: number[]) => a.find((y) => y > year) ?? NaN;
  const now = BENNER.good.includes(year)
    ? 'rok „dobrych czasów” (sprzedaż wg karty)'
    : BENNER.hard.includes(year)
      ? 'rok „trudnych czasów” (kupno wg karty)'
      : BENNER.panic.includes(year)
        ? 'rok paniki wg karty'
        : 'rok przejściowy';
  return { now, nextGood: nx(BENNER.good), nextHard: nx(BENNER.hard), nextPanic: nx(BENNER.panic) };
}

// --------------------------------------------------------- cykl prezydencki

const INAUGURATIONS = [Date.UTC(2017, 0, 20), Date.UTC(2021, 0, 20), Date.UTC(2025, 0, 20), Date.UTC(2029, 0, 20), Date.UTC(2033, 0, 20)];
const ELECTIONS = [Date.UTC(2028, 10, 7), Date.UTC(2032, 10, 2)];

export function presidentialPosition(now = Date.now()): { year: number; progress: number; nextElection: number } {
  const start = [...INAUGURATIONS].reverse().find((t) => t <= now) ?? INAUGURATIONS[0];
  const progress = (now - start) / (1461 * DAY);
  return { year: Math.min(4, Math.floor(progress * 4) + 1), progress, nextElection: ELECTIONS.find((t) => t > now) ?? NaN };
}

// ----------------------------------------------------------- sezonowość

/** Statystyka zwrotów BTC w danym miesiącu kalendarzowym (0–11), z dziennych zamknięć. */
export function monthStats(closes: Point[], month: number): { n: number; avg: number; median: number; up: number } | null {
  const lastOfMonth = new Map<string, number>();
  for (const [t, p] of closes) {
    const d = new Date(t);
    lastOfMonth.set(`${d.getUTCFullYear()}-${d.getUTCMonth()}`, p);
  }
  const r: number[] = [];
  for (const [k, p] of lastOfMonth) {
    const [y, m] = k.split('-').map(Number);
    if (m !== month) continue;
    const prev = lastOfMonth.get(m === 0 ? `${y - 1}-11` : `${y}-${m - 1}`);
    const nowD = new Date();
    if (y === nowD.getUTCFullYear() && m === nowD.getUTCMonth()) continue; // miesiąc w toku
    if (prev) r.push((p / prev - 1) * 100);
  }
  if (!r.length) return null;
  const s = [...r].sort((a, b) => a - b);
  return { n: r.length, avg: r.reduce((a, b) => a + b, 0) / r.length, median: s[Math.floor(s.length / 2)], up: r.filter((x) => x > 0).length };
}
