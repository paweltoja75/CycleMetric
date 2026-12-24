import type { StrikeOi } from '../core/deribit';

export function strikesAroundPrice(strikes: StrikeOi[], price: number | null, maxCount = 11): StrikeOi[] {
  if (!strikes.length) return [];
  if (!price || price <= 0) return strikes.slice(0, maxCount);
  const sorted = [...strikes].sort((a, b) => Math.abs(a.strike - price) - Math.abs(b.strike - price));
  return sorted.slice(0, maxCount).sort((a, b) => a.strike - b.strike);
}
