export type DcaTierMode = 'DEEP_ACCUMULATE' | 'ACCUMULATE' | 'NORMAL' | 'CAUTION' | 'DISTRIBUTE';

export type InflationPathMode = 'real_profile' | 'statistical_synthetic';

export interface DcaHysteresisConfig {
  hysteresisBand: number;
  minStepPct: number;
  maxMultiplier: number;
  minMultiplier: number;
}

export interface SnowballLedgerEvent {
  id: string;
  timestampMs: number;
  type: 'BUY' | 'SELL' | 'REINVEST';
  amountUsd: number;
  btcPriceUsd: number;
  btcDelta: number;
}

export interface SnowballSummary {
  currentBtcBalance: number;
  currentNominalValueUsd: number;
  totalInvestedUsd: number;
  nominalPnLUsd: number;
  nominalReturnPct: number;
}

export interface LongTermGoalProjection {
  targetYear: number;
  yearsRemaining: number;
  annualInflationRatePct: number;
  projectedNominalValueUsd: number;
  projectedRealPurchasingPowerUsd: number;
  goalTargetNominalUsd: number;
  goalTargetRealPurchasingPowerUsd: number;
  estimatedGoalCompletionYear: number | null;
}

export interface DcaDecision {
  mode: DcaTierMode;
  suggestedBuyAmount: number;
  buyMultiplier: number;
  suggestedTrimPct: number;
  reason: string;
}

export function summarizeSnowball(
  events: SnowballLedgerEvent[],
  currentBtcPriceUsd: number,
): SnowballSummary {
  let btcBalance = 0;
  let investedUsd = 0;

  for (const ev of events) {
    if (ev.type === 'BUY' || ev.type === 'REINVEST') {
      btcBalance += ev.btcDelta;
      if (ev.type === 'BUY') {
        investedUsd += ev.amountUsd;
      }
    } else if (ev.type === 'SELL') {
      btcBalance += ev.btcDelta;
      investedUsd -= ev.amountUsd;
    }
  }

  const safeBtc = Math.max(0, btcBalance);
  const safePrice = Math.max(0, currentBtcPriceUsd);
  const currentNominalValueUsd = Number((safeBtc * safePrice).toFixed(2));
  const nominalPnLUsd = Number((currentNominalValueUsd - investedUsd).toFixed(2));
  const nominalReturnPct =
    investedUsd > 0 ? Number(((nominalPnLUsd / investedUsd) * 100).toFixed(2)) : 0;

  return {
    currentBtcBalance: Number(safeBtc.toFixed(8)),
    currentNominalValueUsd,
    totalInvestedUsd: Number(investedUsd.toFixed(2)),
    nominalPnLUsd,
    nominalReturnPct,
  };
}

export function projectLongTermGoal(params: {
  currentNominalValueUsd: number;
  annualContributionUsd: number;
  expectedNominalReturnPct: number;
  goalTargetUsd: number;
  goalIsInRealTerms: boolean;
  inflationMode: InflationPathMode;
  realProfileInflationPct: number;
  statisticalInflationPct: number;
  targetYear: number;
  currentYear?: number;
}): LongTermGoalProjection {
  const nowYear = params.currentYear ?? new Date().getUTCFullYear();
  const targetYear = Math.max(nowYear + 1, params.targetYear);
  const yearsRemaining = targetYear - nowYear;

  const annualInflationRatePct =
    params.inflationMode === 'real_profile'
      ? params.realProfileInflationPct
      : params.statisticalInflationPct;

  const rNom = params.expectedNominalReturnPct / 100;
  const rInf = annualInflationRatePct / 100;

  let projectedNominal = Math.max(0, params.currentNominalValueUsd);
  let completionYear: number | null = null;

  const checkGoalReached = (nomVal: number, yearOffset: number): boolean => {
    const deflator = Math.pow(1 + rInf, yearOffset);
    const realVal = deflator > 0 ? nomVal / deflator : nomVal;
    const goalNom = params.goalIsInRealTerms
      ? params.goalTargetUsd * deflator
      : params.goalTargetUsd;
    const goalReal = params.goalIsInRealTerms
      ? params.goalTargetUsd
      : deflator > 0
        ? params.goalTargetUsd / deflator
        : params.goalTargetUsd;

    return params.goalIsInRealTerms ? realVal >= goalReal : nomVal >= goalNom;
  };

  if (checkGoalReached(projectedNominal, 0)) {
    completionYear = nowYear;
  }

  for (let y = 1; y <= yearsRemaining; y++) {
    projectedNominal = projectedNominal * (1 + rNom) + Math.max(0, params.annualContributionUsd);
    if (completionYear === null && checkGoalReached(projectedNominal, y)) {
      completionYear = nowYear + y;
    }
  }

  const finalDeflator = Math.pow(1 + rInf, yearsRemaining);
  const projectedRealPurchasingPowerUsd =
    finalDeflator > 0 ? projectedNominal / finalDeflator : projectedNominal;

  const goalTargetNominalUsd = params.goalIsInRealTerms
    ? params.goalTargetUsd * finalDeflator
    : params.goalTargetUsd;
  const goalTargetRealPurchasingPowerUsd = params.goalIsInRealTerms
    ? params.goalTargetUsd
    : finalDeflator > 0
      ? params.goalTargetUsd / finalDeflator
      : params.goalTargetUsd;

  return {
    targetYear,
    yearsRemaining,
    annualInflationRatePct,
    projectedNominalValueUsd: Number(projectedNominal.toFixed(2)),
    projectedRealPurchasingPowerUsd: Number(projectedRealPurchasingPowerUsd.toFixed(2)),
    goalTargetNominalUsd: Number(goalTargetNominalUsd.toFixed(2)),
    goalTargetRealPurchasingPowerUsd: Number(goalTargetRealPurchasingPowerUsd.toFixed(2)),
    estimatedGoalCompletionYear: completionYear,
  };
}

export function evaluateDcaDecision(params: {
  riskScore0to1: number;
  baseWeeklyAmountUsd: number;
  previousMode: DcaTierMode;
  config: DcaHysteresisConfig;
}): DcaDecision {
  const r = Math.max(0, Math.min(1, params.riskScore0to1));
  const band = Math.max(0, params.config.hysteresisBand);
  let nextMode: DcaTierMode = params.previousMode;

  if (r < 0.25 - band) {
    nextMode = 'DEEP_ACCUMULATE';
  } else if (r < 0.45 - band) {
    nextMode = 'ACCUMULATE';
  } else if (r <= 0.65 + band) {
    nextMode = 'NORMAL';
  } else if (r <= 0.8 + band) {
    nextMode = 'CAUTION';
  } else {
    nextMode = 'DISTRIBUTE';
  }

  if (nextMode === 'DEEP_ACCUMULATE') {
    const mult = Math.max(1, params.config.maxMultiplier);
    return {
      mode: nextMode,
      suggestedBuyAmount: Number((params.baseWeeklyAmountUsd * mult).toFixed(2)),
      buyMultiplier: mult,
      suggestedTrimPct: 0,
      reason: 'Niskie ryzyko cyklu — wzmożone DCA IN z aktywnym buforem histerezy.',
    };
  }

  if (nextMode === 'ACCUMULATE') {
    const mult = Math.min(params.config.maxMultiplier, 1.5);
    return {
      mode: nextMode,
      suggestedBuyAmount: Number((params.baseWeeklyAmountUsd * mult).toFixed(2)),
      buyMultiplier: mult,
      suggestedTrimPct: 0,
      reason: 'Strefa akumulacji — zwiększona systematyczna wpłata DCA.',
    };
  }

  if (nextMode === 'NORMAL') {
    return {
      mode: nextMode,
      suggestedBuyAmount: Number(params.baseWeeklyAmountUsd.toFixed(2)),
      buyMultiplier: 1,
      suggestedTrimPct: 0,
      reason: 'Środek cyklu — bazowy harmonogram DCA lub utrzymanie pozycji.',
    };
  }

  if (nextMode === 'CAUTION') {
    const mult = Math.max(params.config.minMultiplier, 0.5);
    return {
      mode: nextMode,
      suggestedBuyAmount: Number((params.baseWeeklyAmountUsd * mult).toFixed(2)),
      buyMultiplier: mult,
      suggestedTrimPct: 0,
      reason: 'Podwyższone ryzyko — ograniczenie nowych zakupów DCA.',
    };
  }

  return {
    mode: nextMode,
    suggestedBuyAmount: 0,
    buyMultiplier: 0,
    suggestedTrimPct: 15,
    reason: 'Wysokie ryzyko cyklu — strefa stopniowego realizowania zysków (DCA OUT).',
  };
}
