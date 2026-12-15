import type { Kline, MarketSnapshot, OhlcCandle } from './dataClient';
import { selectCandlesForAnalysis } from '../math/candleMode';
import { evaluateCycleRisk, type RiskEvaluation } from '../math/riskEngine';
import {
  detectBreakOfStructure,
  detectFakeOut,
  evaluateConditionEngine,
  type MarketRegime,
  type StructureSnapshot,
} from '../math/conditionEngine';
import { buildMarketIntelReadings, FALLBACK_MARKET_INTEL } from '../data/marketIntel';

/** Model przekazywany do powłoki interfejsu (window.__CM__). */
export interface LiveModel {
  live: boolean;
  src: 'live' | 'cache' | 'demo';
  time: string;
  risk: number;
  riskPrev: number | null;
  regime: string;
  synth: number;
  phase: number;
  year: number;
  ath: number;
  athPrice: number;
  wk: number;
  d20: number;
  d200: number;
  chg: number;
  prices: Record<string, number>;
  weekly: Kline[];
  daily: Kline[];
}

const HALVING_2024 = Date.UTC(2024, 3, 20);
const DAY = 86_400_000;
const WEEK = 7 * DAY;

const REGIME_PL: Record<RiskEvaluation['regimeLabel'], string> = {
  DEEP_VALUE: 'Głęboka wartość',
  ACCUMULATION: 'Akumulacja',
  NEUTRAL: 'Neutralnie',
  EXPANSION: 'Ekspansja',
  OVERHEATED: 'Przegrzanie',
};

function toCandles(rows: Kline[], now: number): OhlcCandle[] {
  return rows.map((k) => ({
    timestamp: k[0],
    open: k[1],
    high: k[2],
    low: k[3],
    close: k[4],
    volume: k[5],
    closed: k[0] + WEEK <= now,
  }));
}

function mapRiskToRegime(label: RiskEvaluation['regimeLabel']): MarketRegime {
  switch (label) {
    case 'DEEP_VALUE':
      return 'apathy';
    case 'ACCUMULATION':
    case 'NEUTRAL':
      return 'accumulation';
    case 'EXPANSION':
      return 'hype';
    case 'OVERHEATED':
      return 'distribution';
  }
}

export function buildLiveModel(snap: MarketSnapshot, src: 'live' | 'cache', now = Date.now()): LiveModel {
  const candles = toCandles(snap.weekly, now);
  const sel = selectCandlesForAnalysis(candles, true);
  const risk = evaluateCycleRisk(sel.candles);
  const prev = sel.candles.length > 1 ? evaluateCycleRisk(sel.candles.slice(0, -1)) : null;

  const points = sel.candles.map((c) => ({
    time: c.timestamp,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
  }));
  const bos = detectBreakOfStructure(points);
  const structure: StructureSnapshot = {
    ...bos,
    fakeOutDetected: detectFakeOut(points, bos.bosLevel, bos.lastBosDirection),
  };
  const synthesis = evaluateConditionEngine(
    mapRiskToRegime(risk.regimeLabel),
    buildMarketIntelReadings(FALLBACK_MARKET_INTEL),
    structure,
  );

  const price = snap.prices.BTC ?? candles[candles.length - 1].close;
  let athIdx = 0;
  candles.forEach((c, i) => {
    if (c.close > candles[athIdx].close) athIdx = i;
  });
  const athPrice = candles[athIdx].close;
  const phase = (((now - HALVING_2024) / (1461 * DAY)) % 1 + 1) % 1;

  return {
    live: src === 'live',
    src,
    time: new Date(snap.fetchedAt).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }),
    risk: risk.volatilityAdjustedScore,
    riskPrev: prev ? prev.volatilityAdjustedScore : null,
    regime: REGIME_PL[risk.regimeLabel],
    synth: Math.round(synthesis.synthesisScore),
    phase: Math.round(phase * 100),
    year: Math.min(4, Math.floor(phase * 4) + 1),
    ath: (price / athPrice - 1) * 100,
    athPrice,
    wk: Math.max(0, Math.round((now - candles[athIdx].timestamp) / WEEK)),
    d20: risk.sma20w > 0 ? (price / risk.sma20w - 1) * 100 : 0,
    d200: risk.distanceFromSma200wPct,
    chg: snap.change24hPct,
    prices: snap.prices,
    weekly: snap.weekly,
    daily: snap.daily,
  };
}
