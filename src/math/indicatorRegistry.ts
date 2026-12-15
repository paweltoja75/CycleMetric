import {
  CandlePoint,
  IndicatorReading,
  IndicatorRole,
  MarketRegime,
  SignalBias,
} from './conditionEngine';

export type NormalizationMode = 'raw' | 'log' | 'percentile' | 'zscore' | 'index100';

export type IndicatorSourceType = 'builtin' | 'synthetic_expression' | 'pine_plugin';

export interface SeriesPoint {
  time: number;
  value: number;
}

export interface SyntheticSeriesInput {
  id: string;
  label: string;
  points: SeriesPoint[];
}

export interface IndicatorDefinition {
  id: string;
  name: string;
  category: 'cycle' | 'onchain' | 'etf' | 'liquidations' | 'sentiment' | 'macro' | 'custom';
  sourceType: IndicatorSourceType;
  normalization: NormalizationMode;
  baseWeight: number;
  reliability: number;
  roleByRegime: Record<MarketRegime, IndicatorRole>;
  requiresStructureConfirmation?: boolean;
  /** Opcjonalny opis lub kod wtyczki Pine Script */
  pineScriptSource?: string;
  /** Funkcja licząca surową serię z danych wejściowych */
  compute: (context: IndicatorComputeContext) => SeriesPoint[];
  /** Mapowanie ostatniej wartości (znormalizowanej) na bias i siłę sygnału */
  interpret: (normalizedValue: number, rawLatest: number) => {
    bias: SignalBias;
    strength: number;
  };
}

export interface IndicatorComputeContext {
  candles: CandlePoint[];
  extraSeries: Record<string, SeriesPoint[]>;
}

export interface ComputedIndicatorOutput {
  definition: IndicatorDefinition;
  rawSeries: SeriesPoint[];
  normalizedSeries: SeriesPoint[];
  latestRaw: number | null;
  latestNormalized: number | null;
  reading: IndicatorReading | null;
}

/**
 * Wyrównuje dwie lub więcej serii czasowych do wspólnych znaczników czasu
 * metodą ostatniej znanej wartości (forward-fill) — np. makro/ETF vs świece dzienne.
 */
export function alignSeriesForwardFill(
  baseTimes: number[],
  series: SeriesPoint[]
): SeriesPoint[] {
  if (series.length === 0 || baseTimes.length === 0) return [];

  const sorted = [...series].sort((a, b) => a.time - b.time);
  const result: SeriesPoint[] = [];
  let idx = 0;
  let lastKnown: number | null = null;

  for (const t of baseTimes) {
    while (idx < sorted.length && sorted[idx].time <= t) {
      lastKnown = sorted[idx].value;
      idx++;
    }
    if (lastKnown !== null && Number.isFinite(lastKnown)) {
      result.push({ time: t, value: lastKnown });
    }
  }

  return result;
}

/**
 * Normalizuje serię liczbową zgodnie z wybranym trybem matematycznym.
 */
export function normalizeSeries(
  series: SeriesPoint[],
  mode: NormalizationMode
): SeriesPoint[] {
  if (series.length === 0) return [];

  if (mode === 'raw') {
    return series.map((p) => ({ ...p }));
  }

  if (mode === 'log') {
    return series
      .filter((p) => p.value > 0)
      .map((p) => ({ time: p.time, value: Math.log10(p.value) }));
  }

  if (mode === 'index100') {
    const base = series[0].value;
    if (!Number.isFinite(base) || base === 0) return series.map((p) => ({ ...p }));
    return series.map((p) => ({
      time: p.time,
      value: (p.value / base) * 100,
    }));
  }

  if (mode === 'percentile') {
    const values = series.map((p) => p.value).sort((a, b) => a - b);
    return series.map((p) => {
      const rank = values.filter((v) => v <= p.value).length;
      const pct = (rank / values.length) * 100;
      return { time: p.time, value: Number(pct.toFixed(2)) };
    });
  }

  // zscore
  const mean = series.reduce((acc, p) => acc + p.value, 0) / series.length;
  const variance =
    series.reduce((acc, p) => acc + Math.pow(p.value - mean, 2), 0) / series.length;
  const std = Math.sqrt(variance);
  if (std === 0) {
    return series.map((p) => ({ time: p.time, value: 0 }));
  }
  return series.map((p) => ({
    time: p.time,
    value: Number(((p.value - mean) / std).toFixed(4)),
  }));
}

/**
 * Pomocnik do budowy własnych wyrażeń syntetycznych (np. suma koszyka USDT + USDC,
 * iloraz / spread między dwoma aktywami lub wskaźnikami).
 */
export function buildSyntheticExpression(
  baseTimes: number[],
  inputs: Record<string, SeriesPoint[]>,
  combiner: (valuesAtTime: Record<string, number>) => number | null
): SeriesPoint[] {
  const alignedMap: Record<string, Map<number, number>> = {};

  for (const [key, series] of Object.entries(inputs)) {
    const aligned = alignSeriesForwardFill(baseTimes, series);
    alignedMap[key] = new Map(aligned.map((p) => [p.time, p.value]));
  }

  const output: SeriesPoint[] = [];

  for (const t of baseTimes) {
    const snapshot: Record<string, number> = {};
    let complete = true;

    for (const key of Object.keys(inputs)) {
      const val = alignedMap[key].get(t);
      if (val === undefined || !Number.isFinite(val)) {
        complete = false;
        break;
      }
      snapshot[key] = val;
    }

    if (!complete) continue;

    const computed = combiner(snapshot);
    if (computed !== null && Number.isFinite(computed)) {
      output.push({ time: t, value: computed });
    }
  }

  return output;
}

/**
 * Rejestr wskaźników, wyrażeń syntetycznych i wtyczek Pine Script.
 */
export class IndicatorRegistry {
  private definitions = new Map<string, IndicatorDefinition>();

  register(def: IndicatorDefinition): void {
    this.definitions.set(def.id, def);
  }

  unregister(id: string): void {
    this.definitions.delete(id);
  }

  getAll(): IndicatorDefinition[] {
    return Array.from(this.definitions.values());
  }

  getById(id: string): IndicatorDefinition | undefined {
    return this.definitions.get(id);
  }

  /**
   * Rejestruje prostą wtyczkę przeniesioną z Pine Script wraz z funkcją obliczeniową.
   */
  registerPinePlugin(params: {
    id: string;
    name: string;
    pineScriptSource: string;
    normalization?: NormalizationMode;
    baseWeight?: number;
    reliability?: number;
    roleByRegime?: Record<MarketRegime, IndicatorRole>;
    compute: (context: IndicatorComputeContext) => SeriesPoint[];
    interpret: (normalizedValue: number, rawLatest: number) => {
      bias: SignalBias;
      strength: number;
    };
  }): void {
    this.register({
      id: params.id,
      name: params.name,
      category: 'custom',
      sourceType: 'pine_plugin',
      normalization: params.normalization ?? 'percentile',
      baseWeight: params.baseWeight ?? 1.0,
      reliability: params.reliability ?? 0.65,
      roleByRegime: params.roleByRegime ?? {
        apathy: 'conditional_trigger',
        accumulation: 'conditional_trigger',
        hype: 'conditional_trigger',
        distribution: 'conditional_trigger',
      },
      requiresStructureConfirmation: true,
      pineScriptSource: params.pineScriptSource,
      compute: params.compute,
      interpret: params.interpret,
    });
  }

  evaluateAll(context: IndicatorComputeContext): ComputedIndicatorOutput[] {
    return this.getAll().map((def) => {
      const rawSeries = def.compute(context);
      const normalizedSeries = normalizeSeries(rawSeries, def.normalization);

      const latestRaw = rawSeries.length > 0 ? rawSeries[rawSeries.length - 1].value : null;
      const latestNormalized =
        normalizedSeries.length > 0
          ? normalizedSeries[normalizedSeries.length - 1].value
          : null;

      if (latestRaw === null || latestNormalized === null) {
        return {
          definition: def,
          rawSeries,
          normalizedSeries,
          latestRaw: null,
          latestNormalized: null,
          reading: null,
        };
      }

      const interpreted = def.interpret(latestNormalized, latestRaw);

      const reading: IndicatorReading = {
        id: def.id,
        name: def.name,
        bias: interpreted.bias,
        strength: interpreted.strength,
        reliability: def.reliability,
        baseWeight: def.baseWeight,
        roleByRegime: def.roleByRegime,
        requiresStructureConfirmation: def.requiresStructureConfirmation,
      };

      return {
        definition: def,
        rawSeries,
        normalizedSeries,
        latestRaw,
        latestNormalized,
        reading,
      };
    });
  }
}

/**
 * Gotowe przykładowe definicje bazowe:
 * - pozycja ceny względem 200-okresowej SMA (kotwica cyklu),
 * - syntetyczny koszyk płynności stablecoinów (USDT + USDC).
 */
export function createDefaultIndicatorRegistry(): IndicatorRegistry {
  const registry = new IndicatorRegistry();

  registry.register({
    id: 'btc-200sma-multiple',
    name: 'Mnożnik 200 SMA',
    category: 'cycle',
    sourceType: 'builtin',
    normalization: 'raw',
    baseWeight: 1.4,
    reliability: 0.82,
    roleByRegime: {
      apathy: 'anchor',
      accumulation: 'anchor',
      hype: 'anchor',
      distribution: 'anchor',
    },
    compute: ({ candles }) => {
      const period = 200;
      if (candles.length < period) return [];
      const out: SeriesPoint[] = [];
      for (let i = period - 1; i < candles.length; i++) {
        let sum = 0;
        for (let j = i - period + 1; j <= i; j++) {
          sum += candles[j].close;
        }
        const sma = sum / period;
        if (sma > 0) {
          out.push({
            time: candles[i].time,
            value: Number((candles[i].close / sma).toFixed(4)),
          });
        }
      }
      return out;
    },
    interpret: (_norm, multiple) => {
      if (multiple < 0.85) {
        return { bias: 'bearish', strength: Math.min(100, Math.round((1 - multiple) * 180)) };
      }
      if (multiple > 1.8) {
        return { bias: 'bullish', strength: Math.min(100, Math.round((multiple - 1) * 70)) };
      }
      return { bias: 'neutral', strength: 20 };
    },
  });

  registry.register({
    id: 'stablecoin-basket-usdt-usdc',
    name: 'Koszyk Stablecoinów (USDT + USDC)',
    category: 'macro',
    sourceType: 'synthetic_expression',
    normalization: 'index100',
    baseWeight: 1.1,
    reliability: 0.72,
    roleByRegime: {
      apathy: 'conditional_trigger',
      accumulation: 'anchor',
      hype: 'conditional_trigger',
      distribution: 'observer',
    },
    requiresStructureConfirmation: true,
    compute: ({ candles, extraSeries }) => {
      const usdt = extraSeries['USDT_MCAP'] ?? [];
      const usdc = extraSeries['USDC_MCAP'] ?? [];
      if (usdt.length === 0 || usdc.length === 0) return [];
      const baseTimes = candles.map((c) => c.time);
      return buildSyntheticExpression(baseTimes, { usdt, usdc }, (v) => v.usdt + v.usdc);
    },
    interpret: (indexVal) => {
      if (indexVal >= 103) return { bias: 'bullish', strength: Math.min(100, Math.round((indexVal - 100) * 8)) };
      if (indexVal <= 97) return { bias: 'bearish', strength: Math.min(100, Math.round((100 - indexVal) * 8)) };
      return { bias: 'neutral', strength: 15 };
    },
  });

  return registry;
}
