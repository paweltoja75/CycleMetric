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

export type FedCycleType = 'midterm' | 'election' | 'other';

export function cycleTypeOfYear(year: number): FedCycleType {
  const rem = ((year % 4) + 4) % 4;
  if (rem === 2) return 'midterm';
  if (rem === 0) return 'election';
  return 'other';
}

export interface TighteningPath {
  t: number;
  year: number;
  from: number;
  to: number;
  diff: number;
  cycleType: FedCycleType;
  pts: Point[];
  ret30: number | null;
  ret60: number | null;
  ret90: number | null;
}

export function postFomcPaths(fedRate: Point[], closes: Point[], maxDays = 90, minHike = 0.05): TighteningPath[] {
  if (!fedRate.length || !closes.length) return [];
  const sortedRate = [...fedRate].sort((a, b) => a[0] - b[0]);
  const DAY = 86_400_000;
  const out: TighteningPath[] = [];
  let lastHikeT = -Infinity;

  for (let i = 1; i < sortedRate.length; i++) {
    const diff = sortedRate[i][1] - sortedRate[i - 1][1];
    if (diff < minHike) continue;
    const t = sortedRate[i][0];
    if (t - lastHikeT < 7 * DAY) continue;
    lastHikeT = t;

    let i0 = closes.findIndex((p) => Math.abs(p[0] - t) <= DAY / 2);
    if (i0 < 0) {
      let bestDist = Infinity;
      for (let k = 0; k < closes.length; k++) {
        const dist = Math.abs(closes[k][0] - t);
        if (dist < bestDist) {
          bestDist = dist;
          i0 = k;
        }
      }
      if (bestDist > 2 * DAY) continue;
    }

    const base = closes[i0][1];
    if (!base || base <= 0) continue;

    const pts: Point[] = [];
    for (let k = i0; k < closes.length; k++) {
      const d = Math.round((closes[k][0] - closes[i0][0]) / DAY);
      if (d < 0) continue;
      if (d > maxDays) break;
      if (pts.length && pts[pts.length - 1][0] === d) continue;
      pts.push([d, ((closes[k][1] / base) - 1) * 100]);
    }
    if (!pts.length) continue;

    const retAt = (targetD: number): number | null => {
      const exact = pts.find(([day]) => day === targetD);
      if (exact) return exact[1];
      const last = pts[pts.length - 1];
      if (last && last[0] >= targetD) {
        let best = pts[0];
        let minD = Infinity;
        for (const pt of pts) {
          const dist = Math.abs(pt[0] - targetD);
          if (dist < minD) { minD = dist; best = pt; }
        }
        return minD <= 2 ? best[1] : null;
      }
      return null;
    };

    const year = new Date(t).getUTCFullYear();
    out.push({
      t,
      year,
      from: sortedRate[i - 1][1],
      to: sortedRate[i][1],
      diff,
      cycleType: cycleTypeOfYear(year),
      pts,
      ret30: retAt(30),
      ret60: retAt(60),
      ret90: retAt(90),
    });
  }
  return out;
}

export function medianTrajectory(paths: TighteningPath[], maxDays = 90): Point[] {
  if (!paths.length) return [];
  const out: Point[] = [];
  for (let d = 0; d <= maxDays; d++) {
    const vals: number[] = [];
    for (const p of paths) {
      const pt = p.pts.find(([day]) => day === d);
      if (pt) vals.push(pt[1]);
    }
    if (!vals.length) continue;
    vals.sort((a, b) => a - b);
    const mid = Math.floor(vals.length / 2);
    const median = vals.length % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
    out.push([d, median]);
  }
  return out;
}

export interface TighteningSummary {
  count: number;
  medianRet30: number | null;
  medianRet60: number | null;
  medianRet90: number | null;
  winRate90: number | null;
}

export function summarizePaths(paths: TighteningPath[]): TighteningSummary {
  const r30 = paths.map((p) => p.ret30).filter((v): v is number => v != null).sort((a, b) => a - b);
  const r60 = paths.map((p) => p.ret60).filter((v): v is number => v != null).sort((a, b) => a - b);
  const r90 = paths.map((p) => p.ret90).filter((v): v is number => v != null).sort((a, b) => a - b);
  const med = (arr: number[]): number | null => {
    if (!arr.length) return null;
    const mid = Math.floor(arr.length / 2);
    return arr.length % 2 === 1 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
  };
  const pos90 = r90.filter((v) => v > 0).length;
  return {
    count: paths.length,
    medianRet30: med(r30),
    medianRet60: med(r60),
    medianRet90: med(r90),
    winRate90: r90.length ? (pos90 / r90.length) * 100 : null,
  };
}
