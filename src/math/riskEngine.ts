import type { OhlcCandle } from '../core/dataClient.ts';

export interface RiskEvaluation {
  riskScore: number; // 0.00 - 1.00
  volatilityAdjustedScore: number; // 0.00 - 1.00 z uwzględnieniem malejącej zmienności
  regimeLabel: 'DEEP_VALUE' | 'ACCUMULATION' | 'NEUTRAL' | 'EXPANSION' | 'OVERHEATED';
  sma20w: number;
  ema21w: number;
  sma50w: number;
  sma200w: number;
  distanceFromSma200wPct: number;
}

function calcSma(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const slice = values.slice(-Math.min(values.length, period));
  const sum = slice.reduce((acc, v) => acc + v, 0);
  return sum / slice.length;
}

function calcEma(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

function calcRealizedVol(closes: number[], windowSize: number = 30): number {
  if (closes.length < 3) return 0.5;
  const recent = closes.slice(-Math.min(closes.length, windowSize + 1));
  const returns: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    if (recent[i - 1] > 0 && recent[i] > 0) {
      returns.push(Math.log(recent[i] / recent[i - 1]));
    }
  }
  if (returns.length === 0) return 0.5;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance =
    returns.reduce((acc, r) => acc + Math.pow(r - mean, 2), 0) / returns.length;
  return Math.sqrt(variance);
}

export function evaluateCycleRisk(candles: OhlcCandle[]): RiskEvaluation {
  const closes = candles.map((c) => c.close).filter((v) => Number.isFinite(v) && v > 0);
  const lastClose = closes.length > 0 ? closes[closes.length - 1] : 0;

  const sma20w = calcSma(closes, 20);
  const ema21w = calcEma(closes, 21);
  const sma50w = calcSma(closes, 50);
  const sma200w = calcSma(closes, 200);

  const distanceFromSma200wPct =
    sma200w > 0 ? ((lastClose - sma200w) / sma200w) * 100 : 0;

  // Bazowy score 0..1 na bazie relacji do 200W SMA i pozycji w lokalnym zakresie
  const minVal = closes.length > 0 ? Math.min(...closes) : 1;
  const maxVal = closes.length > 0 ? Math.max(...closes) : 2;
  const rangePos = maxVal > minVal ? (lastClose - minVal) / (maxVal - minVal) : 0.5;
  const smaFactor = Math.max(0, Math.min(1, 0.5 + distanceFromSma200wPct / 240));
  const riskScore = Math.max(0, Math.min(1, Number((rangePos * 0.5 + smaFactor * 0.5).toFixed(4))));

  // Kalibracja pod dryf historii / malejącą zmienność
  const vol = calcRealizedVol(closes, 30);
  const volScale = Math.max(0.75, Math.min(1.25, 1 + (0.04 - vol) * 2));
  const volatilityAdjustedScore = Math.max(
    0,
    Math.min(1, Number((0.5 + (riskScore - 0.5) * volScale).toFixed(4))),
  );

  let regimeLabel: RiskEvaluation['regimeLabel'] = 'NEUTRAL';
  if (volatilityAdjustedScore < 0.2) regimeLabel = 'DEEP_VALUE';
  else if (volatilityAdjustedScore < 0.4) regimeLabel = 'ACCUMULATION';
  else if (volatilityAdjustedScore < 0.65) regimeLabel = 'NEUTRAL';
  else if (volatilityAdjustedScore < 0.85) regimeLabel = 'EXPANSION';
  else regimeLabel = 'OVERHEATED';

  return {
    riskScore,
    volatilityAdjustedScore,
    regimeLabel,
    sma20w,
    ema21w,
    sma50w,
    sma200w,
    distanceFromSma200wPct: Number(distanceFromSma200wPct.toFixed(2)),
  };
}
