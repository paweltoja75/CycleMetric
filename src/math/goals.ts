import { GENESIS_MS, powerLawFair } from './powerLaw';

const DAY = 86_400_000;

export interface GoalRow { years: number; t: number; low: number; base: number; high: number; qty: number; invested: number }

/**
 * Scenariusze celu na N lat z trendu Power Law.
 * low  = trend × najniższa krotność trendu z historii (dno bessy),
 * base = trend,
 * high = trend × środek logarytmiczny między trendem a najwyższą krotnością (bez powtórki bańki).
 * DCA: co miesiąc `monthlyUsd` kupowane po cenie trendu (przybliżenie).
 */
export function goalRows(qtyNow: number, monthlyUsd: number, minMult: number, maxMult: number, years = [5, 10, 20], now = Date.now()): GoalRow[] {
  return years.map((y) => {
    const t = now + y * 365.25 * DAY;
    let qty = qtyNow;
    let invested = 0;
    if (monthlyUsd > 0) {
      for (let m = 1; m <= y * 12; m++) {
        const tm = now + m * 30.44 * DAY;
        qty += monthlyUsd / powerLawFair(tm);
        invested += monthlyUsd;
      }
    }
    const f = powerLawFair(t);
    return { years: y, t, low: f * minMult, base: f, high: f * Math.sqrt(Math.max(1, maxMult)), qty, invested };
  });
}

/** Za ile lat trend Power Law osiągnie cenę `target` (null, gdy już powyżej). */
export function yearsToPrice(target: number, now = Date.now()): number | null {
  if (powerLawFair(now) >= target) return null;
  let lo = now, hi = GENESIS_MS + 200 * 365 * DAY;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (powerLawFair(mid) < target) lo = mid;
    else hi = mid;
  }
  return (hi - now) / (365.25 * DAY);
}
