/**
 * Odtwarzanie wykresu świeca po świecy (Chart Lab → Replay): stan bez DOM.
 * Widać tylko świece do bieżącej `k`; przyszłość jest ukryta. Opcjonalnie ćwiczebna pozycja long/short.
 */
export interface ReplayPos { side: 'long' | 'short'; entry: number; k: number }
export interface ReplayState { k: number; startK: number; max: number; pos: ReplayPos | null; trades: number[] }

/** Indeks ostatniej świecy o czasie ≤ t (co najmniej `minBars`, żeby było z czego czytać wykres). */
export function startIndex(times: number[], t: number, minBars = 20): number {
  let i = times.length - 1;
  while (i > 0 && times[i] > t) i--;
  return Math.max(Math.min(minBars, times.length - 1), Math.min(i, times.length - 2));
}

export function newReplay(k: number, max: number): ReplayState {
  return { k, startK: k, max, pos: null, trades: [] };
}

export function stepReplay(s: ReplayState, n: number): ReplayState {
  const k = Math.max(s.startK, Math.min(s.max, s.k + n));
  return { ...s, k };
}

export const atEnd = (s: ReplayState): boolean => s.k >= s.max;

/** Wynik pozycji w % przy cenie `px`. */
export function posPnl(p: ReplayPos, px: number): number {
  return p.side === 'long' ? (px / p.entry - 1) * 100 : (p.entry / px - 1) * 100;
}

export function openPos(s: ReplayState, side: 'long' | 'short', px: number): ReplayState {
  if (s.pos) return s;
  return { ...s, pos: { side, entry: px, k: s.k } };
}

export function closePos(s: ReplayState, px: number): ReplayState {
  if (!s.pos) return s;
  return { ...s, pos: null, trades: [...s.trades, posPnl(s.pos, px)] };
}

/** Łączny wynik transakcji (składany) w %. */
export function totalPnl(trades: number[]): number {
  return (trades.reduce((m, r) => m * (1 + r / 100), 1) - 1) * 100;
}
