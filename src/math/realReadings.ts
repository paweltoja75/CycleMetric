import type { IndicatorReading, MarketRegime } from './conditionEngine';

/**
 * Odczyty do Indeksu Syntezy liczone wyłącznie z prawdziwych świec BTC
 * (zamiast przykładowych danych ETF, likwidacji i Google Trends).
 */
export interface PriceContext {
  price: number;
  sma20w: number;
  ema21w: number;
  sma200w: number;
  /** ryzyko 0..1 z wybranego modelu (Cowen, Power Law albo średnia) */
  risk: number;
  /** zmiana ceny w 4 tygodnie, % */
  chg4w: number;
}

const ALL_ANCHOR: Record<MarketRegime, 'anchor'> = { apathy: 'anchor', accumulation: 'anchor', hype: 'anchor', distribution: 'anchor' };
const clamp = (v: number) => Math.max(0, Math.min(100, v));

export function priceReadings(c: PriceContext): IndicatorReading[] {
  const out: IndicatorReading[] = [];
  const bandHi = Math.max(c.sma20w, c.ema21w);
  const bandLo = Math.min(c.sma20w, c.ema21w);
  if (bandHi > 0) {
    const d = c.price > bandHi ? (c.price / bandHi - 1) * 100 : c.price < bandLo ? (c.price / bandLo - 1) * 100 : 0;
    out.push({
      id: 'px-bmsb',
      name: 'Cena a wstęga hossy (20W SMA / 21W EMA)',
      bias: d > 0 ? 'bullish' : d < 0 ? 'bearish' : 'neutral',
      strength: clamp(Math.abs(d) * 4 + 20),
      reliability: 0.85,
      baseWeight: 1.3,
      roleByRegime: ALL_ANCHOR,
      requiresStructureConfirmation: false,
    });
  }
  if (c.sma200w > 0) {
    const m = c.price / c.sma200w;
    out.push({
      id: 'px-200w',
      name: 'Mnożnik 200W SMA',
      bias: m < 1.3 ? 'bullish' : m > 3 ? 'bearish' : 'neutral',
      strength: clamp(m < 1.3 ? (1.3 - m) * 150 + 30 : m > 3 ? (m - 3) * 40 + 30 : 0),
      reliability: 0.8,
      baseWeight: 1.0,
      roleByRegime: ALL_ANCHOR,
      requiresStructureConfirmation: false,
    });
  }
  out.push({
    id: 'px-risk',
    name: 'Ryzyko ceny (model)',
    bias: c.risk < 0.35 ? 'bullish' : c.risk > 0.65 ? 'bearish' : 'neutral',
    strength: clamp(Math.abs(c.risk - 0.5) * 200),
    reliability: 0.8,
    baseWeight: 1.1,
    roleByRegime: ALL_ANCHOR,
    requiresStructureConfirmation: false,
  });
  out.push({
    id: 'px-mom',
    name: 'Impet 4 tygodni',
    bias: c.chg4w > 3 ? 'bullish' : c.chg4w < -3 ? 'bearish' : 'neutral',
    strength: clamp(Math.abs(c.chg4w) * 3),
    reliability: 0.65,
    baseWeight: 0.8,
    roleByRegime: ALL_ANCHOR,
    requiresStructureConfirmation: true,
  });
  return out;
}
