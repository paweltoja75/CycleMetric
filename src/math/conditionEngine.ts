export type MarketRegime = 'apathy' | 'accumulation' | 'hype' | 'distribution';

export type SignalBias = 'bullish' | 'bearish' | 'neutral';

export type IndicatorRole = 'anchor' | 'conditional_trigger' | 'observer';

export type SynthesisBucket = 'active' | 'watchlist' | 'excluded';

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface IndicatorReading {
  id: string;
  name: string;
  bias: SignalBias;
  /** Znormalizowana siła w zakresie -100..100 lub 0..100 */
  strength: number;
  /** Współczynnik sprawdzalności / jakości w danym kontekście (0..1) */
  reliability: number;
  /** Bazowa waga (np. z wtyczki, wyrażenia lub modułu) */
  baseWeight: number;
  roleByRegime: Record<MarketRegime, IndicatorRole>;
  /** Czy wskaźnik wymaga potwierdzenia strukturalnego w bieżącym reżimie */
  requiresStructureConfirmation?: boolean;
  /** Czy wskaźnik jest potwierdzony przez zewnętrzne zdarzenie (np. BoS / przepływ) */
  eventConfirmed?: boolean;
}

export interface StructureSnapshot {
  /** Ostatni wykryty Break of Structure: 'up' | 'down' | null */
  lastBosDirection: 'up' | 'down' | null;
  /** Poziom cenowy / wartości, przy którym nastąpił BoS */
  bosLevel: number | null;
  /** Ile zamkniętych świec utrzymuje się struktura po BoS */
  barsSinceBos: number;
  /** Wymagana liczba świec do pełnego potwierdzenia struktury */
  requiredConfirmationBars: number;
  /** Poziom unieważnienia scenariusza (np. lokalny dołek/szczyt) */
  invalidationLevel: number | null;
  /** Czy wykryto oznaki fake-outu (wybicie z szybkim powrotem pod/nad poziom) */
  fakeOutDetected: boolean;
  /** Opcjonalny odczyt uwagi tłumu / lewaru (-100..100, gdzie dodatnie = przegrzanie/hype) */
  crowdHeatScore?: number;
}

export interface EvaluatedIndicatorItem {
  id: string;
  name: string;
  bias: SignalBias;
  role: IndicatorRole;
  bucket: SynthesisBucket;
  effectiveWeight: number;
  weightedContribution: number;
  reason: string;
}

export interface ConditionEngineResult {
  regime: MarketRegime;
  /** Syntetyczny wynik w zakresie -100..100 (ujemne = presja/bessa, dodatnie = impet/hossa) */
  synthesisScore: number;
  /** Pewność oceny 0..1 */
  confidence: number;
  /** Co się zadziało (twardy opis struktury i warunków) */
  whatHappened: string;
  /** Na co patrzeć dalej */
  whatToWatch: string;
  /** Poziom unieważnienia */
  invalidationSummary: string;
  /** Czy sygnał jest w fazie testu / potencjalnego fake-outu */
  isFakeOutRisk: boolean;
  items: EvaluatedIndicatorItem[];
}

export interface ConditionEngineConfig {
  /** Próg wiarygodności, poniżej którego wskaźnik wypada z aktywnej syntezy */
  minReliabilityForSynthesis: number;
  /** Kara wagowa przy fałszywym wybiciu / braku potwierdzenia */
  unconfirmedPenaltyFactor: number;
  /** Wzmocnienie przy w pełni potwierdzonym BoS */
  confirmedBosBoost: number;
}

export const DEFAULT_CONDITION_CONFIG: ConditionEngineConfig = {
  minReliabilityForSynthesis: 0.35,
  unconfirmedPenaltyFactor: 0.25,
  confirmedBosBoost: 1.25,
};

/**
 * Wykrywa prosty, deterministyczny Break of Structure (BoS) na zamkniętych świecach.
 * Lookback określa okno lokalnych ekstremów.
 */
export function detectBreakOfStructure(
  candles: CandlePoint[],
  lookback = 10,
  confirmationBars = 2
): Omit<StructureSnapshot, 'fakeOutDetected' | 'crowdHeatScore'> {
  if (candles.length < lookback + 2) {
    return {
      lastBosDirection: null,
      bosLevel: null,
      barsSinceBos: 0,
      requiredConfirmationBars: confirmationBars,
      invalidationLevel: null,
    };
  }

  const closed = candles.slice(0, -1);
  const lastClosed = closed[closed.length - 1];
  const windowSlice = closed.slice(-(lookback + 1), -1);

  const prevHigh = Math.max(...windowSlice.map((c) => c.high));
  const prevLow = Math.min(...windowSlice.map((c) => c.low));

  if (lastClosed.close > prevHigh) {
    let barsAbove = 0;
    for (let i = closed.length - 1; i >= 0; i--) {
      if (closed[i].close > prevHigh) barsAbove++;
      else break;
    }
    return {
      lastBosDirection: 'up',
      bosLevel: prevHigh,
      barsSinceBos: barsAbove,
      requiredConfirmationBars: confirmationBars,
      invalidationLevel: prevLow,
    };
  }

  if (lastClosed.close < prevLow) {
    let barsBelow = 0;
    for (let i = closed.length - 1; i >= 0; i--) {
      if (closed[i].close < prevLow) barsBelow++;
      else break;
    }
    return {
      lastBosDirection: 'down',
      bosLevel: prevLow,
      barsSinceBos: barsBelow,
      requiredConfirmationBars: confirmationBars,
      invalidationLevel: prevHigh,
    };
  }

  return {
    lastBosDirection: null,
    bosLevel: null,
    barsSinceBos: 0,
    requiredConfirmationBars: confirmationBars,
    invalidationLevel: prevLow,
  };
}

/**
 * Wykrywa potencjalny fake-out: cena wyszła poza poziom BoS, ale ostatnie zamknięcie wróciło pod/nad niego.
 */
export function detectFakeOut(candles: CandlePoint[], bosLevel: number | null, direction: 'up' | 'down' | null): boolean {
  if (bosLevel === null || direction === null || candles.length < 3) return false;

  const recent = candles.slice(-3);
  const last = recent[recent.length - 1];
  const hadBreak =
    direction === 'up'
      ? recent.slice(0, -1).some((c) => c.high > bosLevel || c.close > bosLevel)
      : recent.slice(0, -1).some((c) => c.low < bosLevel || c.close < bosLevel);

  if (!hadBreak) return false;

  if (direction === 'up') {
    return last.close < bosLevel;
  }
  return last.close > bosLevel;
}

/**
 * Asymetryczny mnożnik reakcji na emocje i newsy zależnie od reżimu:
 * - w apatii / akumulacji rynek karze pochopny optymizm i fałszywe wybicia,
 * - w hype / dystrybucji rośnie ryzyko przegrzania i gwałtownego czyszczenia lewaru.
 */
function getRegimeAsymmetryMultiplier(regime: MarketRegime, bias: SignalBias, crowdHeatScore = 0): number {
  const heat = Math.max(-100, Math.min(100, crowdHeatScore));

  if (regime === 'apathy' || regime === 'accumulation') {
    if (bias === 'bullish') {
      // W apatii/akumulacji nadmierne rozgrzanie tłumu na odbiciu częściej bywa pułapką
      return heat > 50 ? 0.65 : 0.9;
    }
    if (bias === 'bearish') {
      // Bessa / negatywny impuls ma w tym reżimie większą wagę ostrzegawczą
      return 1.15;
    }
  }

  if (regime === 'hype' || regime === 'distribution') {
    if (bias === 'bullish' && heat > 65) {
      // Skrajne rozgrzanie tłumu w hossie zwiększa ryzyko gwałtownego cofnięcia/likwidacji
      return 0.75;
    }
    if (bias === 'bearish') {
      return 1.1;
    }
  }

  return 1.0;
}

/**
 * Główny silnik warunkowości i „Indeksu Syntezy”.
 */
export function evaluateConditionEngine(
  regime: MarketRegime,
  indicators: IndicatorReading[],
  structure: StructureSnapshot,
  config: ConditionEngineConfig = DEFAULT_CONDITION_CONFIG
): ConditionEngineResult {
  const bosConfirmed =
    structure.lastBosDirection !== null &&
    structure.barsSinceBos >= structure.requiredConfirmationBars &&
    !structure.fakeOutDetected;

  const isFakeOutRisk =
    structure.fakeOutDetected ||
    (structure.lastBosDirection !== null &&
      structure.barsSinceBos > 0 &&
      structure.barsSinceBos < structure.requiredConfirmationBars);

  let weightedSum = 0;
  let totalActiveWeight = 0;
  let reliabilityAcc = 0;

  const items: EvaluatedIndicatorItem[] = indicators.map((ind) => {
    const role = ind.roleByRegime[regime] ?? 'observer';
    const asymmetryMult = getRegimeAsymmetryMultiplier(regime, ind.bias, structure.crowdHeatScore);

    // 1. Wskaźnik o zbyt niskiej sprawdzalności wypada z aktywnej syntezy
    if (ind.reliability < config.minReliabilityForSynthesis) {
      return {
        id: ind.id,
        name: ind.name,
        bias: ind.bias,
        role,
        bucket: 'excluded',
        effectiveWeight: 0,
        weightedContribution: 0,
        reason: `Niska sprawdzalność w reżimie (${Math.round(ind.reliability * 100)}%) — odsunięty z indeksu.`,
      };
    }

    // 2. Wskaźnik w trybie obserwatora nie wchodzi do głównego wyniku syntezy
    if (role === 'observer') {
      return {
        id: ind.id,
        name: ind.name,
        bias: ind.bias,
        role,
        bucket: 'watchlist',
        effectiveWeight: 0,
        weightedContribution: 0,
        reason: 'Rola obserwatora w bieżącym reżimie — tylko do podglądu.',
      };
    }

    // 3. Warunkowość: byczy sygnał w bessie/apatii wymaga potwierdzenia strukturalnego (np. BoS)
    const needsBosForBullish =
      (regime === 'apathy' || regime === 'accumulation') &&
      ind.bias === 'bullish' &&
      (ind.requiresStructureConfirmation ?? role === 'conditional_trigger');

    const structureSupportsBullish =
      structure.lastBosDirection === 'up' && (bosConfirmed || Boolean(ind.eventConfirmed));

    let gateMultiplier = 1.0;
    let bucket: SynthesisBucket = 'active';
    let reason = 'Spełnia kryteria reżimu i wchodzi do Indeksu Syntezy.';

    if (needsBosForBullish && !structureSupportsBullish) {
      gateMultiplier = config.unconfirmedPenaltyFactor;
      bucket = 'watchlist';
      reason = structure.fakeOutDetected
        ? 'Wykryto fake-out po wybiciu — sygnał byczy w bessie przycięty.'
        : `Brak potwierdzonego BoS w górę (${structure.barsSinceBos}/${structure.requiredConfirmationBars} świec) — waga przycięta.`;
    } else if (needsBosForBullish && structureSupportsBullish) {
      gateMultiplier = config.confirmedBosBoost;
      bucket = 'active';
      reason = 'Potwierdzony BoS / zdarzenie strukturalne — sygnał byczy odblokował pełną wagę.';
    } else if (structure.fakeOutDetected && ind.bias === 'bullish') {
      gateMultiplier = config.unconfirmedPenaltyFactor;
      bucket = 'watchlist';
      reason = 'Fake-out na strukturze — obniżona waga impulsu wzrostowego.';
    }

    const effectiveWeight = Math.max(
      0,
      ind.baseWeight * ind.reliability * gateMultiplier * asymmetryMult
    );

    const signedStrength =
      ind.bias === 'bullish'
        ? Math.abs(ind.strength)
        : ind.bias === 'bearish'
          ? -Math.abs(ind.strength)
          : 0;

    const weightedContribution = signedStrength * effectiveWeight;

    if (bucket === 'active' && effectiveWeight > 0) {
      weightedSum += weightedContribution;
      totalActiveWeight += effectiveWeight;
      reliabilityAcc += ind.reliability * effectiveWeight;
    }

    return {
      id: ind.id,
      name: ind.name,
      bias: ind.bias,
      role,
      bucket,
      effectiveWeight: Number(effectiveWeight.toFixed(3)),
      weightedContribution: Number(weightedContribution.toFixed(2)),
      reason,
    };
  });

  const synthesisScore =
    totalActiveWeight > 0
      ? Number(Math.max(-100, Math.min(100, weightedSum / totalActiveWeight)).toFixed(2))
      : 0;

  const confidence =
    totalActiveWeight > 0
      ? Number(Math.max(0, Math.min(1, reliabilityAcc / totalActiveWeight)).toFixed(2))
      : 0;

  const whatHappened = structure.fakeOutDetected
    ? `Reżim: ${regime}. Wykryto potencjalny fake-out względem poziomu ${structure.bosLevel ?? 'struktury'} — matematyka nie uznaje tego za pewny zwrot.`
    : structure.lastBosDirection
      ? `Reżim: ${regime}. Ostatni BoS: ${structure.lastBosDirection.toUpperCase()} (${structure.barsSinceBos}/${structure.requiredConfirmationBars} świec potwierdzenia). Indeks Syntezy: ${synthesisScore}.`
      : `Reżim: ${regime}. Brak nowego BoS; Indeks Syntezy: ${synthesisScore}.`;

  const whatToWatch =
    structure.lastBosDirection === 'up'
      ? `Czy cena utrzyma się powyżej poziomu ${structure.bosLevel ?? 'BoS'} i czy nie nastąpi powrót poniżej strefy unieważnienia.`
      : `Czy pojawi się potwierdzony BoS w górę z utrzymaniem w czasie oraz jak zachowuje się przelewarowanie/nastroje tłumu.`;

  const invalidationSummary =
    structure.invalidationLevel !== null
      ? `Poziom unieważnienia struktury: ${structure.invalidationLevel}.`
      : 'Brak sztywnego poziomu unieważnienia — weryfikuj strukturę swingów.';

  return {
    regime,
    synthesisScore,
    confidence,
    whatHappened,
    whatToWatch,
    invalidationSummary,
    isFakeOutRisk,
    items,
  };
}
