import type { Point } from './stats';
import { DAY } from './cycleStats';

export interface ChristmasRow {
  year: number;
  price: number;
  ret1: number | null;
  ret2: number | null;
  ret3: number | null;
  ret4: number | null;
  now: number | null;
}

export interface ChristmasSummary {
  winRate1: number;
  winRate4: number;
  avgRet1: number;
  avgRet4: number;
}

export function christmasReturns(closes: Point[]): ChristmasRow[] {
  if (!closes.length) return [];
  const firstYear = new Date(closes[0][0]).getUTCFullYear();
  const currentYear = new Date().getUTCFullYear();
  const latestPrice = closes[closes.length - 1][1];
  const maxTime = Math.max(Date.now(), closes[closes.length - 1][0]);
  const dec25Prices = new Map<number, number>();
  for (let y = Math.max(2011, firstYear); y <= currentYear; y++) {
    const targetMs = Date.UTC(y, 11, 25);
    if (targetMs > maxTime) break;
    let best: number | null = null;
    let minDiff = Infinity;
    for (const [t, p] of closes) {
      const diff = Math.abs(t - targetMs);
      if (diff <= 2 * DAY && diff < minDiff) {
        minDiff = diff;
        best = p;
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
      now: (latestPrice / p - 1) * 100,
    });
  }
  return rows;
}

export function christmasSummary(rows: ChristmasRow[]): ChristmasSummary {
  const with1 = rows.filter((r) => r.ret1 != null);
  const with4 = rows.filter((r) => r.ret4 != null);
  const winRate1 = with1.length ? (with1.filter((r) => r.ret1! > 0).length / with1.length) * 100 : 0;
  const winRate4 = with4.length ? (with4.filter((r) => r.ret4! > 0).length / with4.length) * 100 : 0;
  const avgRet1 = with1.length ? with1.reduce((s, r) => s + r.ret1!, 0) / with1.length : 0;
  const avgRet4 = with4.length ? with4.reduce((s, r) => s + r.ret4!, 0) / with4.length : 0;
  return { winRate1, winRate4, avgRet1, avgRet4 };
}
