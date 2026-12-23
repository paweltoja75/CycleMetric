import type { Point } from './stats';

/**
 * Surowce i energia: ryzyko 0–1 w stylu Cowena dla dowolnej serii cen (log ceny do długiej średniej,
 * znormalizowany min–max z przeszłości), siła względna (momentum) i proporcje, np. miedź/złoto.
 * Dane miesięczne MFW z FRED lub dzienne (ropa, gaz).
 */
export interface Commodity { id: string; name: string; group: 'energia' | 'metale' | 'szlachetne'; unit: string; note: string }

export const COMMODITIES: Commodity[] = [
  { id: 'DCOILWTICO', name: 'Ropa WTI', group: 'energia', unit: 'USD/bbl', note: 'krew gospodarki, drogie paliwo często kończy hossy' },
  { id: 'DCOILBRENTEU', name: 'Ropa Brent', group: 'energia', unit: 'USD/bbl', note: 'cena światowa' },
  { id: 'DHOILNYH', name: 'Diesel / olej opałowy', group: 'energia', unit: 'USD/gal', note: 'paliwo transportu i przemysłu; spadek bez spadku ropy = słabnący popyt (McGlone)' },
  { id: 'DHHNGSP', name: 'Gaz ziemny (Henry Hub)', group: 'energia', unit: 'USD/MMBtu', note: 'bardzo zmienny, zależy od pogody' },
  { id: 'PURANUSDM', name: 'Uran', group: 'energia', unit: 'USD/lb', note: 'energia jądrowa, długie kontrakty, cykle wieloletnie' },
  { id: 'PCOPPUSDM', name: 'Miedź', group: 'metale', unit: 'USD/t', note: '„dr Miedź”: barometr wzrostu i elektryfikacji' },
  { id: 'PNICKUSDM', name: 'Nikiel', group: 'metale', unit: 'USD/t', note: 'stal nierdzewna i baterie' },
  { id: 'PTINUSDM', name: 'Cyna', group: 'metale', unit: 'USD/t', note: 'lut w elektronice i chipach, mała i skupiona podaż' },
  { id: 'PALUMUSDM', name: 'Aluminium', group: 'metale', unit: 'USD/t', note: 'energochłonny w produkcji' },
  { id: 'GOLD', name: 'Złoto (PAXG)', group: 'szlachetne', unit: 'USD/oz', note: 'rusza pierwsze: strach i tanie pieniądze' },
];

/** Średnie miesięczne z serii dziennej (do porównań z danymi miesięcznymi). */
export function monthly(pts: Point[]): Point[] {
  const m = new Map<string, { t: number; s: number; n: number }>();
  for (const [t, v] of pts) {
    const d = new Date(t);
    const k = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    const e = m.get(k) ?? { t: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), s: 0, n: 0 };
    e.s += v; e.n++;
    m.set(k, e);
  }
  return [...m.values()].sort((a, b) => a.t - b.t).map((e) => [e.t, e.s / e.n] as Point);
}

/** Ryzyko 0–1: log(cena/średnia z `win` okresów), min–max liczone tylko z przeszłości. */
export function assetRisk(pts: Point[], win: number): Point[] {
  const out: Point[] = [];
  let sum = 0, mn = Infinity, mx = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    sum += pts[i][1];
    if (i >= win) sum -= pts[i - win][1];
    if (i < win - 1 || pts[i][1] <= 0) continue;
    const x = Math.log(pts[i][1] / (sum / win));
    mn = Math.min(mn, x); mx = Math.max(mx, x);
    if (mx > mn && i >= win * 2) out.push([pts[i][0], (x - mn) / (mx - mn)]);
  }
  return out;
}

/** Zmiana % w ostatnich `months` miesiącach (dla serii miesięcznej). */
export function momentum(pts: Point[], months: number): number | null {
  if (pts.length <= months) return null;
  const a = pts[pts.length - 1 - months][1], b = pts[pts.length - 1][1];
  return a > 0 ? (b / a - 1) * 100 : null;
}

/** Iloraz dwóch serii miesięcznych po tym samym miesiącu. */
export function ratioMonthly(a: Point[], b: Point[]): Point[] {
  const key = (t: number): string => { const d = new Date(t); return `${d.getUTCFullYear()}-${d.getUTCMonth()}`; };
  const mb = new Map(b.map(([t, v]) => [key(t), v]));
  const out: Point[] = [];
  for (const [t, v] of a) { const d = mb.get(key(t)); if (d && d > 0) out.push([t, v / d]); }
  return out;
}

/**
 * „Uczciwa” rentowność 10Y z proporcji miedź/złoto (metoda Jeffreya Gundlacha, DoubleLine):
 * regresja liniowa miesięcznej 10Y na proporcji z tych samych miesięcy. Zwraca linię dopasowania
 * dla każdego miesiąca proporcji i ostatnią lukę (10Y − wartość z modelu, w pp).
 * Dodatnia luka = obligacje „tanie” względem gospodarki, ujemna = „drogie”.
 */
export function fairYieldFromRatio(ratio: Point[], y10m: Point[]): { fair: Point[]; gap: number | null; r2: number | null } {
  const key = (t: number): string => { const d = new Date(t); return `${d.getUTCFullYear()}-${d.getUTCMonth()}`; };
  const my = new Map(y10m.map(([t, v]) => [key(t), v]));
  const xs: number[] = [], ys: number[] = [];
  for (const [t, v] of ratio) { const y = my.get(key(t)); if (y != null) { xs.push(v); ys.push(y); } }
  if (xs.length < 24) return { fair: [], gap: null, r2: null };
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, myy = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - myy); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - myy) ** 2; }
  if (!sxx || !syy) return { fair: [], gap: null, r2: null };
  const b = sxy / sxx, a = myy - b * mx;
  const fair = ratio.map(([t, v]) => [t, a + b * v] as Point);
  const lastY = y10m[y10m.length - 1];
  const fairAt = fair.find(([t]) => key(t) === key(lastY[0])) ?? fair[fair.length - 1];
  return { fair, gap: lastY[1] - fairAt[1], r2: (sxy * sxy) / (sxx * syy) };
}

/**
 * „Destrukcja popytu” (sugestie #116, #137, #111): trend surowców przemysłowych (miedź + ropa WTI)
 * przeliczony na ryzyko 0–1 i zestawiony z oczekiwaną inflacją (T10YIE). Spadek miedzi i ropy
 * przy malejących oczekiwaniach inflacji = gospodarka hamuje, popyt znika (scenariusz McGlone'a).
 */
export function demandDestruction(copperM: Point[], oilM: Point[], breakevenDaily: Point[]): {
  risk: number | null; cu6: number | null; oil6: number | null; be3: number | null; state: 'destruction' | 'reflation' | 'mixed';
} {
  const r = (m: Point[]): number | null => { const x = assetRisk(m, Math.max(12, Math.min(48, Math.floor(m.length / 3)))); return x.length ? x[x.length - 1][1] : null; };
  const rs = [r(copperM), r(oilM)].filter((x): x is number => x != null);
  const cu6 = momentum(copperM, 6), oil6 = momentum(oilM, 6);
  const beM = monthly(breakevenDaily);
  const be3 = beM.length > 3 ? beM[beM.length - 1][1] - beM[beM.length - 4][1] : null;
  const down = cu6 != null && oil6 != null && cu6 < 0 && oil6 < 0;
  const up = cu6 != null && oil6 != null && cu6 > 0 && oil6 > 0;
  const state = down && (be3 == null || be3 <= 0) ? 'destruction' : up && (be3 == null || be3 >= 0) ? 'reflation' : 'mixed';
  return { risk: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null, cu6, oil6, be3, state };
}

/**
 * Kaskada wyprzedzająca (sugestia #86, McGlone: BTC prowadzi płynność): które aktywa mają ujemne
 * 3-miesięczne momentum, w kolejności BTC → miedź → ropa → akcje. Domino przewraca się od lewej.
 */
export function dominoChain(items: Array<{ name: string; m: Point[] }>): Array<{ name: string; mom: number | null; down: boolean }> {
  return items.map(({ name, m }) => { const mom = momentum(m, 3); return { name, mom, down: mom != null && mom < 0 }; });
}
