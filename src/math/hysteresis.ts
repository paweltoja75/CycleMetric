export interface HysteresisConfig {
  baseWeeklyAmount: number;
  minMultiplier: number; // np. 0.25x na szczycie cyklu
  maxMultiplier: number; // np. 3.0x w głębokiej akumulacji
  bufferBand: number; // szerokość strefy buforowej wokół progu, np. 0.03
}

export interface HysteresisDecision {
  multiplier: number;
  suggestedAmount: number;
  inBufferZone: boolean;
  previousMultiplier: number;
}

export const DEFAULT_HYSTERESIS_CONFIG: HysteresisConfig = {
  baseWeeklyAmount: 100,
  minMultiplier: 0.25,
  maxMultiplier: 3.0,
  bufferBand: 0.03,
};

function mapScoreToTargetMultiplier(score: number, cfg: HysteresisConfig): number {
  const clamped = Math.max(0, Math.min(1, score));
  // Im niższe ryzyko (bliżej 0), tym wyższy mnożnik DCA
  const raw =
    cfg.maxMultiplier - clamped * (cfg.maxMultiplier - cfg.minMultiplier);
  return Number(raw.toFixed(2));
}

export function applyDcaHysteresis(
  riskScore: number,
  previousMultiplier: number,
  cfg: HysteresisConfig = DEFAULT_HYSTERESIS_CONFIG,
): HysteresisDecision {
  const targetMultiplier = mapScoreToTargetMultiplier(riskScore, cfg);
  const delta = Math.abs(targetMultiplier - previousMultiplier);
  const minStepToSwitch = cfg.bufferBand * (cfg.maxMultiplier - cfg.minMultiplier);

  if (delta < minStepToSwitch) {
    const keptMultiplier = Number(previousMultiplier.toFixed(2));
    return {
      multiplier: keptMultiplier,
      suggestedAmount: Number((cfg.baseWeeklyAmount * keptMultiplier).toFixed(2)),
      inBufferZone: true,
      previousMultiplier,
    };
  }

  return {
    multiplier: targetMultiplier,
    suggestedAmount: Number((cfg.baseWeeklyAmount * targetMultiplier).toFixed(2)),
    inBufferZone: false,
    previousMultiplier,
  };
}
