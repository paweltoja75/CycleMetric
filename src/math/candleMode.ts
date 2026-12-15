import type { OhlcCandle } from '../core/dataClient.ts';

export interface CandleSelectionResult {
  candles: OhlcCandle[];
  referenceCandle: OhlcCandle | null;
  usedClosedOnly: boolean;
}

export function selectCandlesForAnalysis(
  candles: OhlcCandle[],
  candleCloseMode: boolean,
): CandleSelectionResult {
  if (candles.length === 0) {
    return {
      candles: [],
      referenceCandle: null,
      usedClosedOnly: candleCloseMode,
    };
  }

  if (!candleCloseMode) {
    return {
      candles,
      referenceCandle: candles[candles.length - 1],
      usedClosedOnly: false,
    };
  }

  const closedCandles = candles.filter((c) => c.closed);
  if (closedCandles.length > 0) {
    return {
      candles: closedCandles,
      referenceCandle: closedCandles[closedCandles.length - 1],
      usedClosedOnly: true,
    };
  }

  // Fallback awaryjny, gdyby żadna świeca nie miała flagi closed
  const withoutLive = candles.length > 1 ? candles.slice(0, -1) : candles;
  return {
    candles: withoutLive,
    referenceCandle: withoutLive[withoutLive.length - 1],
    usedClosedOnly: true,
  };
}
