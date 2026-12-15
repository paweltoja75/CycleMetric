import type { Point } from './stats';

/**
 * Cykle czasowe w stylu Boba Loukasa (pomysł przeniesiony z repozytorium DRAFT, tam był tylko szkic).
 * Cykl to odległość dołek → dołek. Liczy się:
 * - ile trwa bieżący cykl i kiedy otwiera się okno kolejnego dołka (średnia długość ±10%),
 * - translacja: gdzie w cyklu wypadł szczyt. Po połowie = prawa translacja (siła), przed = lewa (słabość),
 * - porażka cyklu: cena zamyka się poniżej poprzedniego dołka cyklu (sygnał słabości wyższego cyklu).
 * Cykle dzienne BTC trwają zwykle ok. 60 dni (50–70), tygodniowe ok. 26 tygodni.
 */

const DAY = 86_400_000;

export interface CycleWindow {
  lows: Point[];
  /** średnia długość zakończonych cykli (dni) */
  avgLen: number;
  lastLow: Point;
  daysSinceLow: number;
  /** szczyt bieżącego cyklu */
  peak: Point;
  peakDay: number;
  translation: 'prawa' | 'lewa' | 'za wcześnie';
  /** cena zamknęła się poniżej dołka bieżącego cyklu */
  failed: boolean;
  /** dołek bieżącego cyklu niżej niż poprzedni (seria niższych dołków) */
  lowerLow: boolean;
  windowFrom: number;
  windowTo: number;
  /** 'przed oknem' | 'w oknie' | 'po oknie' */
  status: 'przed oknem' | 'w oknie' | 'po oknie';
}

/**
 * Wyznacza kolejne dołki cyklu: od dołka startowego szuka minimum w przedziale [minLen, maxLen] dni.
 * Ostatni (niezakończony) cykl to ten, którego okno wyszukiwania jeszcze się nie zamknęło.
 */
export function cycleLows(closes: Point[], startT: number, minLen: number, maxLen: number, now = Date.now()): Point[] {
  const lows: Point[] = [];
  let cur = closes.find((p) => p[0] >= startT);
  if (!cur) return lows;
  // dołek startowy = minimum w ±minLen/2 wokół startT
  cur = minIn(closes, startT - (minLen / 2) * DAY, startT + (minLen / 2) * DAY) ?? cur;
  lows.push(cur);
  for (let guard = 0; guard < 500; guard++) {
    const a = cur[0] + minLen * DAY;
    const b = cur[0] + maxLen * DAY;
    if (b > now) break;
    const m = minIn(closes, a, b);
    if (!m) break;
    lows.push(m);
    cur = m;
  }
  return lows;
}

function minIn(closes: Point[], a: number, b: number): Point | null {
  let best: Point | null = null;
  for (const p of closes) {
    if (p[0] < a) continue;
    if (p[0] > b) break;
    if (!best || p[1] < best[1]) best = p;
  }
  return best;
}

export function analyzeCycle(closes: Point[], startT: number, minLen: number, maxLen: number, now = Date.now()): CycleWindow | null {
  const lows = cycleLows(closes, startT, minLen, maxLen, now);
  if (lows.length < 2) return null;
  let lastLow = lows[lows.length - 1];
  // Dołek mógł już wypaść w bieżącym, niezamkniętym oknie: najniższe zamknięcie po minLen dniach.
  const pending = minIn(closes, lastLow[0] + minLen * DAY, now);
  const lastClose = closes[closes.length - 1];
  // potwierdzenie: od kandydata minęło min. 7 dni i cena odbiła o co najmniej 5%
  if (pending && pending[0] < lastClose[0] - 7 * DAY && lastClose[1] > pending[1] * 1.05) {
    lows.push(pending);
    lastLow = pending;
  }
  const lens: number[] = [];
  for (let i = 1; i < lows.length; i++) lens.push((lows[i][0] - lows[i - 1][0]) / DAY);
  const recent = lens.slice(-8);
  const avgLen = recent.reduce((s, x) => s + x, 0) / recent.length;
  const after = closes.filter((p) => p[0] >= lastLow[0]);
  const peak = after.reduce((m, p) => (p[1] > m[1] ? p : m), after[0]);
  const daysSinceLow = Math.round((lastClose[0] - lastLow[0]) / DAY);
  const peakDay = Math.round((peak[0] - lastLow[0]) / DAY);
  const translation = daysSinceLow < avgLen * 0.5 ? 'za wcześnie' : peakDay > avgLen * 0.5 ? 'prawa' : 'lewa';
  const prevLow = lows[lows.length - 2];
  const failed = lastClose[1] < lastLow[1];
  const lowerLow = lastLow[1] < prevLow[1];
  const windowFrom = lastLow[0] + avgLen * 0.9 * DAY;
  const windowTo = lastLow[0] + avgLen * 1.1 * DAY;
  const status = lastClose[0] < windowFrom ? 'przed oknem' : lastClose[0] <= windowTo ? 'w oknie' : 'po oknie';
  return { lows, avgLen, lastLow, daysSinceLow, peak, peakDay, translation, failed, lowerLow, windowFrom, windowTo, status };
}
