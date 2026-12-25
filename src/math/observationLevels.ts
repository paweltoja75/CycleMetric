import { bandPrice, BANDS } from './quantileFan';
import { detectCycles } from './cycleStats';
import type { Point } from './stats';

export interface ObservationLevel {
  id: string;
  name: string;
  price: number;
  priceHigh?: number;
  subText: string;
  pctDiff: number;
}

export interface GoldenPocketRetracement {
  low: number;
  high: number;
  bottomPrice: number;
  topPrice: number;
  mid: number;
  pctDiff: number;
}

export function calcGoldenPocket(closes: Point[], currentPrice: number, now = Date.now()): GoldenPocketRetracement | null {
  if (!closes || closes.length === 0) return null;
  const cycles = detectCycles(closes, now);
  let lastTop: { t: number; p: number } | null = null;
  let lastBottom: { t: number; p: number } | null = null;

  for (let i = cycles.length - 1; i >= 0; i--) {
    const c = cycles[i];
    if (c.top) {
      lastTop = c.top;
      lastBottom = c.bottomBefore;
      break;
    }
  }

  if (!lastTop || !lastBottom || lastTop.p <= lastBottom.p) return null;

  const range = lastTop.p - lastBottom.p;
  const low = lastTop.p - 0.65 * range;
  const high = lastTop.p - 0.618 * range;
  const mid = (low + high) / 2;
  const pctDiff = currentPrice > 0 ? ((currentPrice / mid) - 1) * 100 : 0;

  return {
    low,
    high,
    bottomPrice: lastBottom.p,
    topPrice: lastTop.p,
    mid,
    pctDiff,
  };
}

export function calcQuantileLevels(timestamp: number, currentPrice: number): ObservationLevel[] {
  const selectedBands = [
    { band: BANDS[0], name: '1. percentyl siatki kwantylowej (Q1)' },
    { band: BANDS[3], name: 'Mediana siatki kwantylowej (Q50)' },
  ];

  return selectedBands.map(({ band, name }) => {
    const price = bandPrice(band, timestamp);
    const pctDiff = currentPrice > 0 ? ((currentPrice / price) - 1) * 100 : 0;
    return {
      id: `q_${band.q}`,
      name,
      price,
      subText: `siatka kwantylowa ${band.label}`,
      pctDiff,
    };
  });
}

export function calcObservationLevels(options: {
  closes?: Point[];
  currentPrice: number;
  realizedPrice?: number | null;
  realizedDate?: string | null;
  timestamp?: number;
}): ObservationLevel[] {
  const { closes = [], currentPrice, realizedPrice, realizedDate, timestamp = Date.now() } = options;
  const levels: ObservationLevel[] = [];

  if (realizedPrice && realizedPrice > 0) {
    const pctDiff = currentPrice > 0 ? ((currentPrice / realizedPrice) - 1) * 100 : 0;
    levels.push({
      id: 'realized',
      name: 'Cena realizowana',
      price: realizedPrice,
      subText: realizedDate ? `${realizedDate} · on-chain` : 'on-chain',
      pctDiff,
    });
  }

  const quantiles = calcQuantileLevels(timestamp, currentPrice);
  levels.push(...quantiles);

  const gp = calcGoldenPocket(closes, currentPrice, timestamp);
  if (gp) {
    levels.push({
      id: 'golden_pocket',
      name: 'Złoty kieszonek (golden pocket)',
      price: gp.low,
      priceHigh: gp.high,
      subText: 'zniesienie 61,8–65% od dna do szczytu',
      pctDiff: gp.pctDiff,
    });
  }

  return levels;
}

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__CM_OBS_LEVELS__ = calcObservationLevels;
}
