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
  { id: 'DHHNGSP', name: 'Gaz ziemny (Henry Hub)', group: 'energia', unit: 'USD/MMBtu', note: 'bardzo zmienny, zależy od pogody' },
  { id: 'PURANUSDM', name: 'Uran', group: 'energia', unit: 'USD/lb', note: 'energia jądrowa, długie kontrakty, cykle wieloletnie' },
  { id: 'PCOPPUSDM', name: 'Miedź', group: 'metale', unit: 'USD/t', note: '„dr Miedź”: barometr wzrostu i elektryfikacji' },
  { id: 'PNICKUSDM', name: 'Nikiel', group: 'metale', unit: 'USD/t', note: 'stal nierdzewna i baterie' },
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
