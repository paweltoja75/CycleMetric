import { valueAt, type Point } from './stats';

const DAY = 86_400_000;

/** Przybliżona podaż BTC w dniu t z harmonogramu halvingów (bez danych z węzła). */
const HALVINGS: Array<[number, number, number]> = [
  // [początek epoki, podaż na początku, nagroda za blok]
  [Date.UTC(2009, 0, 3), 0, 50],
  [Date.UTC(2012, 10, 28), 10_500_000, 25],
  [Date.UTC(2016, 6, 9), 15_750_000, 12.5],
  [Date.UTC(2020, 4, 11), 18_375_000, 6.25],
  [Date.UTC(2024, 3, 20), 19_687_500, 3.125],
  [Date.UTC(2028, 3, 15), 20_343_750, 1.5625],
];
export function btcSupplyAt(t: number): number {
  let k = 0;
  while (k + 1 < HALVINGS.length && HALVINGS[k + 1][0] <= t) k++;
  const [t0, s0, r] = HALVINGS[k];
  return Math.min(21e6, s0 + ((t - t0) / DAY) * 144 * r);
}

/**
 * Dominacja stablecoinów względem BTC (sugestie #119, #134): podaż stablecoinów / (podaż stablecoinów + kapitalizacja BTC), w %.
 * To przybliżenie USDT.D z darmowych danych z historią (DefiLlama + cena BTC). Rośnie, gdy kapitał ucieka z BTC do „gotówki krypto”.
 * „Poziom unieważnienia”: wybicie ponad maksimum z 90 dni = ucieczka od ryzyka, spadek pod minimum = apetyt na ryzyko.
 */
export function stableDominance(stablesBn: Point[], closes: Point[]): Point[] {
  const out: Point[] = [];
  for (const [t, s] of stablesBn) {
    const p = valueAt(closes, t);
    if (!p || !(s > 0)) continue;
    const cap = (p * btcSupplyAt(t)) / 1e9;
    out.push([t, (s / (s + cap)) * 100]);
  }
  return out;
}

export function stableDomSignal(dom: Point[], days = 90): { now: number; hi: number; lo: number; state: 'riskoff' | 'riskon' | 'range' } | null {
  if (dom.length < 30) return null;
  const last = dom[dom.length - 1];
  const win = dom.filter(([t]) => t >= last[0] - days * DAY && t < last[0] - 7 * DAY).map((p) => p[1]);
  if (win.length < 20) return null;
  const hi = Math.max(...win), lo = Math.min(...win);
  return { now: last[1], hi, lo, state: last[1] > hi ? 'riskoff' : last[1] < lo ? 'riskon' : 'range' };
}
