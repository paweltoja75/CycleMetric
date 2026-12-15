import { valueAt, type Point } from './stats';

/**
 * Płynność netto Fed (mld USD) = bilans Fed (WALCL, mln USD) − konto TGA (WTREGEN, mld USD)
 * − reverse repo (RRPONTSYD, mld USD). Liczona w datach odczytów bilansu (co tydzień).
 */
export function netLiquidity(walcl: Point[], tga: Point[], rrp: Point[]): Point[] {
  const out: Point[] = [];
  for (const [t, w] of walcl) {
    const g = valueAt(tga, t);
    const r = valueAt(rrp, t);
    if (g == null) continue;
    out.push([t, w / 1000 - g - (r ?? 0)]);
  }
  return out;
}
