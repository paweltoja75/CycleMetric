/** Czyste funkcje statystyczne (bez DOM). */

export type Point = [number, number]; // [czas ms, wartość]

const DAY = 86_400_000;

/** Klucz dnia UTC, np. 19700 — pozwala łączyć serie o różnych godzinach. */
export const dayKey = (t: number): number => Math.floor(t / DAY);

export function pearson(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 3) return null;
  let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  const ma = sa / n, mb = sb / n;
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - ma, db = b[i] - mb;
    cov += da * db; va += da * da; vb += db * db;
  }
  if (va === 0 || vb === 0) return null;
  return cov / Math.sqrt(va * vb);
}

/**
 * Dzienne zmiany dwóch serii, liczone tylko na wspólnych dniach (np. dni sesji giełdowej).
 * mode 'log' = log-zwroty (ceny), 'diff' = różnice (rentowności w %).
 */
export function alignedChanges(x: Point[], y: Point[], mode: 'log' | 'diff' = 'log'): { t: number[]; a: number[]; b: number[] } {
  const mx = new Map<number, number>();
  for (const [t, v] of x) mx.set(dayKey(t), v);
  const common: Array<[number, number, number]> = [];
  for (const [t, v] of y) {
    const xv = mx.get(dayKey(t));
    if (xv != null && Number.isFinite(xv) && Number.isFinite(v)) common.push([t, xv, v]);
  }
  common.sort((p, q) => p[0] - q[0]);
  const t: number[] = [], a: number[] = [], b: number[] = [];
  for (let i = 1; i < common.length; i++) {
    const [ti, xi, yi] = common[i];
    const [, xp, yp] = common[i - 1];
    if (xp <= 0 || xi <= 0) continue;
    t.push(ti);
    a.push(Math.log(xi / xp));
    b.push(mode === 'log' ? (yp > 0 && yi > 0 ? Math.log(yi / yp) : 0) : yi - yp);
  }
  return { t, a, b };
}

/** Krocząca korelacja Pearsona z oknem `win` obserwacji. */
export function rollingCorrelation(x: Point[], y: Point[], win: number, mode: 'log' | 'diff' = 'log'): Point[] {
  const { t, a, b } = alignedChanges(x, y, mode);
  const out: Point[] = [];
  for (let i = win; i <= a.length; i++) {
    const r = pearson(a.slice(i - win, i), b.slice(i - win, i));
    if (r != null) out.push([t[i - 1], r]);
  }
  return out;
}

/**
 * Nachylenie beta w regresji liniowej y względem x: beta = Cov(y, x) / Var(x).
 * assetReturns = zwroty aktywa (np. BTC), benchReturns = zwroty benchmarku (np. Nasdaq).
 */
export function betaSlope(assetReturns: number[], benchReturns: number[]): number | null {
  const n = Math.min(assetReturns.length, benchReturns.length);
  if (n < 3) return null;
  let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += assetReturns[i]; sb += benchReturns[i]; }
  const ma = sa / n, mb = sb / n;
  let cov = 0, vb = 0;
  for (let i = 0; i < n; i++) {
    const da = assetReturns[i] - ma, db = benchReturns[i] - mb;
    cov += da * db;
    vb += db * db;
  }
  if (vb === 0) return null;
  return cov / vb;
}

export interface BetaAsymmetryResult {
  downBeta: number;
  upBeta: number;
  ratio: number;
}

/**
 * Wylicza Downside Beta (dni spadków bench < 0), Upside Beta (dni wzrostów bench > 0)
 * oraz współczynnik asymetrii (Downside Beta / Upside Beta).
 */
export function calcBetaAsymmetry(assetReturns: number[], benchReturns: number[], minPoints = 3): BetaAsymmetryResult | null {
  const n = Math.min(assetReturns.length, benchReturns.length);
  const aDown: number[] = [], bDown: number[] = [];
  const aUp: number[] = [], bUp: number[] = [];
  for (let i = 0; i < n; i++) {
    const bv = benchReturns[i];
    if (bv < 0) {
      aDown.push(assetReturns[i]);
      bDown.push(bv);
    } else if (bv > 0) {
      aUp.push(assetReturns[i]);
      bUp.push(bv);
    }
  }
  if (bDown.length < minPoints || bUp.length < minPoints) return null;
  const downBeta = betaSlope(aDown, bDown);
  const upBeta = betaSlope(aUp, bUp);
  if (downBeta == null || upBeta == null || upBeta <= 0) return null;
  const ratio = downBeta / upBeta;
  return { downBeta, upBeta, ratio };
}

/** Kroczący wskaźnik asymetrii Downside / Upside Beta z oknem `win` obserwacji. */
export function rollingBetaAsymmetry(asset: Point[], benchmark: Point[], win = 120, mode: 'log' | 'diff' = 'log'): Point[] {
  const { t, a, b } = alignedChanges(asset, benchmark, mode);
  const out: Point[] = [];
  for (let i = win; i <= a.length; i++) {
    const res = calcBetaAsymmetry(a.slice(i - win, i), b.slice(i - win, i));
    if (res != null && Number.isFinite(res.ratio)) {
      out.push([t[i - 1], Math.round(res.ratio * 1000) / 1000]);
    }
  }
  return out;
}

/** Ostatnia wartość wskaźnika asymetrii w oknie `win` obserwacji. */
export function latestBetaAsymmetry(asset: Point[], benchmark: Point[], win = 120, mode: 'log' | 'diff' = 'log'): BetaAsymmetryResult | null {
  const { a, b } = alignedChanges(asset, benchmark, mode);
  if (a.length < win) return null;
  return calcBetaAsymmetry(a.slice(a.length - win), b.slice(b.length - win));
}

/** Ostatnia wartość serii nie późniejsza niż t (seria posortowana rosnąco). */
export function valueAt(series: Point[], t: number): number | null {
  let lo = 0, hi = series.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid][0] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans >= 0 ? series[ans][1] : null;
}

/** Zmiana rok do roku w % dla serii miesięcznej (np. CPI). */
export function yoy(series: Point[]): Point[] {
  const byMonth = new Map<string, number>();
  const key = (t: number) => { const d = new Date(t); return `${d.getUTCFullYear()}-${d.getUTCMonth()}`; };
  for (const [t, v] of series) byMonth.set(key(t), v);
  const out: Point[] = [];
  for (const [t, v] of series) {
    const d = new Date(t);
    const prev = byMonth.get(`${d.getUTCFullYear() - 1}-${d.getUTCMonth()}`);
    if (prev) out.push([t, (v / prev - 1) * 100]);
  }
  return out;
}

/** Zmiana wartości względem odczytu sprzed `days` dni. */
export function changeOver(series: Point[], days: number): number | null {
  if (!series.length) return null;
  const last = series[series.length - 1];
  const prev = valueAt(series, last[0] - days * DAY);
  return prev == null ? null : last[1] - prev;
}

/** Iloraz serii a/b: dla każdego punktu a bierze ostatnią znaną wartość b (np. weekend złota/akcji). */
export function ratioSeries(a: Point[], b: Point[], maxGapDays = 5): Point[] {
  const out: Point[] = [];
  let j = 0;
  for (const [t, v] of a) {
    while (j + 1 < b.length && b[j + 1][0] <= t) j++;
    if (!b.length || b[j][0] > t || t - b[j][0] > maxGapDays * DAY || !(b[j][1] > 0)) continue;
    out.push([t, v / b[j][1]]);
  }
  return out;
}

/** Zmiana procentowa ostatniej wartości względem wartości sprzed `days` dni. */
export function pctOver(series: Point[], days: number): number | null {
  if (!series.length) return null;
  const last = series[series.length - 1];
  const prev = valueAt(series, last[0] - days * DAY);
  return prev == null || prev === 0 ? null : (last[1] / prev - 1) * 100;
}
