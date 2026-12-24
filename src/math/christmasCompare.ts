import type { Point } from './stats';
import { DAY } from './cycleStats';

export interface ChristmasRow {
  year: number;
  price: number;
  ret1: number | null;
  ret2: number | null;
  ret3: number | null;
  ret4: number | null;
}

export function christmasReturns(closes: Point[]): ChristmasRow[] {
  if (!closes.length) return [];
  const firstYear = new Date(closes[0][0]).getUTCFullYear();
  const currentYear = new Date().getUTCFullYear();
  const dec25Prices = new Map<number, number>();
  for (let y = Math.max(2011, firstYear); y <= currentYear; y++) {
    const targetMs = Date.UTC(y, 11, 25);
    if (targetMs > Date.now()) break;
    let best: number | null = null;
    for (const [t, p] of closes) {
      if (t <= targetMs && targetMs - t <= 3 * DAY) {
        best = p;
      } else if (t > targetMs) {
        break;
      }
    }
    if (best != null) {
      dec25Prices.set(y, best);
    }
  }
  const years = Array.from(dec25Prices.keys()).sort((a, b) => a - b);
  const rows: ChristmasRow[] = [];
  for (const y of years) {
    const p = dec25Prices.get(y)!;
    const p1 = dec25Prices.get(y + 1);
    const p2 = dec25Prices.get(y + 2);
    const p3 = dec25Prices.get(y + 3);
    const p4 = dec25Prices.get(y + 4);
    rows.push({
      year: y,
      price: p,
      ret1: p1 != null ? (p1 / p - 1) * 100 : null,
      ret2: p2 != null ? (p2 / p - 1) * 100 : null,
      ret3: p3 != null ? (p3 / p - 1) * 100 : null,
      ret4: p4 != null ? (p4 / p - 1) * 100 : null,
    });
  }
  return rows;
}
