import type { Point } from './stats';

/**
 * Cykle stóp Fed: wykrywa początek serii podwyżek i obniżek z dziennej stopy (górna granica, FRED DFEDTARU)
 * i liczy trajektorię BTC od tego dnia (cena / cena w dniu zero). Do wykresu nakładki (overlay) i tabeli.
 */

export interface FedTurn { t: number; kind: 'hike' | 'cut'; from: number; to: number }

/**
 * Początek cyklu = pierwsza zmiana stopy w przeciwnym kierunku niż poprzednia
 * albo pierwsza zmiana po co najmniej `pauseDays` dniach bez ruchu (9 miesięcy).
 */
export function fedTurns(rate: Point[], pauseDays = 270): FedTurn[] {
  const out: FedTurn[] = [];
  let lastDir = 0;
  let lastMoveT = -Infinity;
  for (let i = 1; i < rate.length; i++) {
    const d = rate[i][1] - rate[i - 1][1];
    if (Math.abs(d) < 1e-6) continue;
    const dir = Math.sign(d);
    const t = rate[i][0];
    if (dir !== lastDir || t - lastMoveT > pauseDays * 86_400_000) out.push({ t, kind: dir > 0 ? 'hike' : 'cut', from: rate[i - 1][1], to: rate[i][1] });
    lastDir = dir;
    lastMoveT = t;
  }
  return out;
}

/** Trajektoria: [dni od zera, cena/cena0] dla dni od `before` (ujemne) do `after`. */
export function trajectory(closes: Point[], t0: number, before = 90, after = 540): Point[] {
  const DAY = 86_400_000;
  let i0 = closes.findIndex((p) => p[0] >= t0 - DAY / 2);
  if (i0 < 0) return [];
  const base = closes[i0][1];
  const out: Point[] = [];
  for (let i = Math.max(0, i0 - before * 2); i < closes.length; i++) {
    const d = Math.round((closes[i][0] - closes[i0][0]) / DAY);
    if (d < -before) continue;
    if (d > after) break;
    out.push([d, closes[i][1] / base]);
  }
  return out;
}

/** Wartość trajektorii po `d` dniach (ostatni punkt ≤ d) albo null. */
export function trajAt(tr: Point[], d: number): number | null {
  let v: number | null = null;
  for (const p of tr) {
    if (p[0] > d) break;
    v = p[1];
  }
  return tr.length && tr[tr.length - 1][0] >= d ? v : null;
}

/**
 * Oczekiwania rynku wobec stopy Fed z krzywej bonów skarbowych (FRED: DGS3MO, DGS6MO, DGS1, DGS2).
 * Rentowność bonu na dany termin ≈ średnia oczekiwana stopa do tego terminu. Różnica do środka
 * przedziału Fed, w ruchach po 0,25 pp, daje przybliżoną liczbę obniżek (−) lub podwyżek (+).
 * To przybliżenie (bez premii terminowej i różnicy bon/fed funds), nie dane CME FedWatch.
 */
export interface RateExp { label: string; months: number; yield: number; diff: number; moves: number }
export function rateExpectations(mid: number, ys: Array<{ label: string; months: number; v: number | null }>): RateExp[] {
  return ys
    .filter((y): y is { label: string; months: number; v: number } => y.v != null && Number.isFinite(y.v))
    .map((y) => {
      // średnia oczekiwana do terminu ≈ y; zakładamy liniową ścieżkę, więc stopa na końcu ≈ mid + 2·(y − mid)
      const diff = y.v - mid;
      return { label: y.label, months: y.months, yield: y.v, diff, moves: Math.round(((2 * diff) / 0.25) * 2) / 2 };
    });
}
