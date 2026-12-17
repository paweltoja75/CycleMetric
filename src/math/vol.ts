/** Zmienność: zrealizowana z cen dziennych i pozycja bieżącej wartości na tle historii. */
import type { Point } from './stats';

/** Zrealizowana zmienność roczna w % z `win` dziennych zwrotów logarytmicznych (rynek 24/7, więc √365). */
export function realizedVol(closes: Point[], win = 30): Point[] {
  const out: Point[] = [];
  if (closes.length <= win) return out;
  const r: number[] = [];
  for (let i = 1; i < closes.length; i++) r.push(Math.log(closes[i][1] / closes[i - 1][1]));
  let s = 0, s2 = 0;
  for (let i = 0; i < r.length; i++) {
    s += r[i];
    s2 += r[i] * r[i];
    if (i >= win) {
      s -= r[i - win];
      s2 -= r[i - win] * r[i - win];
    }
    if (i >= win - 1) {
      const m = s / win;
      const v = Math.max(0, (s2 - win * m * m) / (win - 1));
      out.push([closes[i + 1][0], Math.sqrt(v) * Math.sqrt(365) * 100]);
    }
  }
  return out;
}

/** Jaki odsetek historii był niżej niż ostatnia wartość (0–100). */
export function percentileNow(pts: Point[]): number | null {
  if (pts.length < 20) return null;
  const last = pts[pts.length - 1][1];
  const below = pts.filter((p) => p[1] < last).length;
  return Math.round((below / (pts.length - 1)) * 100);
}

export function dvolWord(v: number): { label: string; cls: string } {
  if (v < 40) return { label: 'Spokój (tanie opcje)', cls: 'ok' };
  if (v < 55) return { label: 'Normalnie', cls: '' };
  if (v < 75) return { label: 'Nerwowo', cls: 'wa' };
  return { label: 'Panika lub euforia', cls: 'er' };
}
