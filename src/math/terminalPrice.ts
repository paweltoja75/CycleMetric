import type { Point } from './stats';

/**
 * Wylicza Terminal Price na podstawie ceny transferowej (Transferred Price / 21 mln).
 * Składowe opierają się na skumulowanych Coin Days Destroyed (CDD).
 */
export function terminalPrice(transferredPrice: Point[]): Point[] {
  return transferredPrice.map(([t, v]) => [t, v / 21] as Point);
}

/**
 * Ocena relacji bieżącej ceny do poziomu Terminal Price.
 */
export function terminalRatio(price: number, tp: number): number {
  return tp > 0 ? price / tp : 0;
}
