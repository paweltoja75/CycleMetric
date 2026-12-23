/**
 * Cena realizowana BTC z całej historii (CoinMetrics, od 2010), wspólna dla kart on-chain i reżimu ryzyka.
 * Gdy CoinMetrics jeszcze nie odpowiedział, bierzemy 4 lata z BGeometrics.
 */
import type { Point } from '../math/stats';
import { cachedOnchain, loadOnchain } from './cvddData';
import { getData } from './store';

let memo: Point[] | null = null;
let joined: { base: Point[]; n: number; pts: Point[] } | null = null;
const toPts = (p: Array<{ t: number; v: number }> | undefined): Point[] | null => (p?.length ? p.map((x) => [x.t, x.v] as Point) : null);

export function realizedHistory(): Point[] {
  memo ??= toPts(cachedOnchain()?.rprice);
  const recent = getData().onchain?.series['realized-price'] ?? [];
  if (!memo) return recent;
  // zapasowy plik CoinMetrics bywa opóźniony o miesiące: końcówkę bierzemy wtedy z BGeometrics
  const end = memo[memo.length - 1][0];
  if (joined?.base !== memo || joined.n !== recent.length) joined = { base: memo, n: recent.length, pts: [...memo, ...recent.filter(([t]) => t > end)] };
  return joined.pts;
}

let tried = false;
/** Pobiera historię raz na uruchomienie (moduł źródła trzyma ją 12 h) i odświeża kartę, gdy przyjdzie. */
export function ensureRealized(el: HTMLElement): void {
  if (tried) return;
  tried = true;
  void loadOnchain().then((d) => {
    if (!d.rprice.length) return;
    memo = toPts(d.rprice);
    el.dispatchEvent(new Event('cm-redraw'));
  }).catch(() => undefined);
}
