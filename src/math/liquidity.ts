import { valueAt, type Point } from './stats';

/**
 * Płynność netto Fed (mld USD) = bilans Fed (WALCL, mln USD) − konto TGA (WTREGEN, mld USD)
 * − reverse repo (RRPONTSYD, mld USD). Liczona w datach odczytów bilansu (co tydzień).
 */
/**
 * FRED podaje WTREGEN w mln USD (wcześniej w mld). TGA nigdy nie przekroczyła 2 bln USD,
 * więc wartość powyżej 20 000 to na pewno miliony. Zwraca mld USD.
 */
export const tgaBn = (v: number): number => (v > 20_000 ? v / 1000 : v);

export function ticTrend(pts: Point[]): number | null {
  if (pts.length < 3) return null;
  return pts.slice(-3).reduce((acc, [, v]) => acc + v, 0);
}

export function netLiquidity(walcl: Point[], tga: Point[], rrp: Point[]): Point[] {
  const out: Point[] = [];
  for (const [t, w] of walcl) {
    const g = valueAt(tga, t);
    const r = valueAt(rrp, t);
    if (g == null) continue;
    out.push([t, w / 1000 - tgaBn(g) - (r ?? 0)]);
  }
  return out;
}

/**
 * Płynność globalna w mld USD (uproszczenie metody Michaela Howella, CrossBorder Capital):
 * płynność netto Fed + bilans EBC (ECBASSETSW, mln EUR × USD/EUR) + bilans BoJ (JPNASSETS, 100 mln JPY ÷ JPY/USD).
 * Liczona w datach płynności netto (co tydzień); bilans BoJ jest miesięczny, więc bierzemy ostatni znany.
 * Zmiany kursów też zmieniają wynik i to jest zamierzone: silny dolar zaciska płynność na świecie.
 */
export function globalLiquidity(net: Point[], ecb: Point[], eurusd: Point[], boj: Point[], usdjpy: Point[]): Point[] {
  const out: Point[] = [];
  const DAY = 86_400_000;
  for (const [t, n] of net) {
    const e = valueAt(ecb, t), fx1 = valueAt(eurusd, t), j = valueAt(boj, t), fx2 = valueAt(usdjpy, t);
    if (e == null || fx1 == null || j == null || fx2 == null) continue;
    // nie mieszamy z odczytem BoJ starszym niż 75 dni (opóźniona publikacja)
    const lastBoj = boj.filter(([x]) => x <= t).at(-1);
    if (!lastBoj || t - lastBoj[0] > 75 * DAY) continue;
    out.push([t, n + (e / 1000) * fx1 + j / (10 * fx2)]);
  }
  return out;
}

/** Składniki płynności globalnej w ostatnim punkcie (mld USD). */
export function excessLiquidityRegime(net: Point[]): { loose: boolean; yoy: number } | null {
  if (net.length < 2) return null;
  const last = net[net.length - 1];
  const prev = net.filter(([t]) => t <= last[0] - 365 * 86400000).at(-1);
  if (!prev) return null;
  const yoy = last[1] - prev[1];
  return { loose: yoy >= 0, yoy };
}

export function globalParts(net: Point[], ecb: Point[], eurusd: Point[], boj: Point[], usdjpy: Point[]): { fed: number; ecb: number; boj: number } | null {
  const n = net.at(-1);
  if (!n) return null;
  const e = valueAt(ecb, n[0]), f1 = valueAt(eurusd, n[0]), j = valueAt(boj, n[0]), f2 = valueAt(usdjpy, n[0]);
  if (e == null || f1 == null || j == null || f2 == null) return null;
  return { fed: n[1], ecb: (e / 1000) * f1, boj: j / (10 * f2) };
}
