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
