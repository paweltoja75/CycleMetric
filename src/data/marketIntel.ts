import { IndicatorReading, MarketRegime, SignalBias } from '../math/conditionEngine';

export interface BtcNetworkIntel {
  /** Aktualnie wydobyta podaż BTC */
  minedSupplyBtc: number;
  /** Twardy limit podaży BTC */
  maxSupplyBtc: number;
  /** Szacowany wolumen monet nieaktywnych / potencjalnie utraconych (np. stare, nieruszane uśpione salda) */
  estimatedDormantOrLostBtc: number;
  /** Dzienna emisja nowych BTC (po halvingu z 2024 r. ok. 450 BTC/dzień) */
  dailyIssuanceBtc: number;
  /** Hashrate w EH/s */
  hashrateEh: number;
  /** Zmiana trudności sieci w % (ostatnia korekta) */
  difficultyChangePct: number;
  /** Udział opłat transakcyjnych w nagrodzie bloku w % */
  feeSharePct: number;
  /** Szacowane rezerwy kopaczy w BTC oraz ich zmiana w % (np. 30d) */
  minerReservesBtc: number;
  minerReserveChangePct30d: number;
}

export interface EtfFundFlowItem {
  ticker: string;
  name: string;
  regionOrChannel: string;
  netFlowUsd1d: number;
  netFlowUsd5d: number;
  netFlowBtc1d: number;
  volumeUsd1d: number;
  aumUsd: number;
  navPremiumPct?: number;
}

export interface BtcEtfIntel {
  /** Łączny Market Cap / AUM śledzonych ETF-ów BTC w USD */
  totalAumUsd: number;
  /** Łączna liczba BTC trzymana w ETF-ach */
  totalHeldBtc: number;
  /** Napływ/odpływ netto w USD (1d, 5d, 20d) */
  netFlowUsd1d: number;
  netFlowUsd5d: number;
  netFlowUsd20d: number;
  /** Napływ/odpływ netto w BTC (1d, 5d) */
  netFlowBtc1d: number;
  netFlowBtc5d: number;
  /** Ile % dziennej emisji BTC pochłania (lub dodaje) 5-dniowa średnia napływu ETF */
  shareOfDailyIssuancePct: number;
  /** Wskaźnik rotacji vs realny przepływ (wysoki wolumen przy niskim przepływie netto = rotacja) */
  rotationVsNetFlowRatio: number;
  /** Ocena wpływu na płynność i cenę BTC (-100..100) */
  liquidityImpactScore: number;
  funds: EtfFundFlowItem[];
}

export interface LiquidationClusterIntel {
  /** Dominująca strona przelewarowania / likwidacji */
  dominantSide: 'longs' | 'shorts' | 'balanced';
  /** Intensywność znormalizowana 0..100 (np. pod narastający żółty akcent na wykresie) */
  intensity0to100: number;
  /** Likwidacje 24h w mln USD (longi vs shorty) */
  liquidationsLongUsdM: number;
  liquidationsShortUsdM: number;
  /** Szacowane skupienie lewaru w pobliżu bieżącej ceny (-100 = gęste shorty, +100 = gęste longi) */
  leverageSkew: number;
}

export interface GoogleTrendsIntel {
  query: string;
  timeframe: string;
  region: string;
  /** Znormalizowany odczyt Google Trends 0..100 */
  interestScore0to100: number;
  /** Zmiana względem poprzedniego okresu w % */
  deltaPct: number;
  /** Czy uwaga rośnie szybciej niż struktura ceny (ryzyko szumu / spóźnionej euforii) */
  divergesFromPrice: boolean;
}

export interface MarketIntelSnapshot {
  updatedAt: number;
  network: BtcNetworkIntel;
  etf: BtcEtfIntel;
  liquidations: LiquidationClusterIntel;
  trends: GoogleTrendsIntel;
}

/**
 * Bezpieczne wartości domyślne / przykładowe, żeby aplikacja miała spójny model
 * zanim podepniesz własne źródła lub cache z dataClient.ts.
 */
export const FALLBACK_MARKET_INTEL: MarketIntelSnapshot = {
  updatedAt: Date.now(),
  network: {
    minedSupplyBtc: 19_960_000,
    maxSupplyBtc: 21_000_000,
    estimatedDormantOrLostBtc: 3_700_000,
    dailyIssuanceBtc: 450,
    hashrateEh: 760,
    difficultyChangePct: 1.8,
    feeSharePct: 4.2,
    minerReservesBtc: 1_810_000,
    minerReserveChangePct30d: -1.4,
  },
  etf: {
    totalAumUsd: 112_000_000_000,
    totalHeldBtc: 1_290_000,
    netFlowUsd1d: -145_000_000,
    netFlowUsd5d: -620_000_000,
    netFlowUsd20d: -1_850_000_000,
    netFlowBtc1d: -1_620,
    netFlowBtc5d: -6_950,
    shareOfDailyIssuancePct: -308.9,
    rotationVsNetFlowRatio: 8.4,
    liquidityImpactScore: -38,
    funds: [
      {
        ticker: 'IBIT',
        name: 'iShares Bitcoin Trust',
        regionOrChannel: 'US Spot ETF',
        netFlowUsd1d: -65_000_000,
        netFlowUsd5d: -240_000_000,
        netFlowBtc1d: -725,
        volumeUsd1d: 1_950_000_000,
        aumUsd: 54_000_000_000,
        navPremiumPct: 0.02,
      },
      {
        ticker: 'FBTC',
        name: 'Fidelity Wise Origin Bitcoin Fund',
        regionOrChannel: 'US Spot ETF',
        netFlowUsd1d: -42_000_000,
        netFlowUsd5d: -195_000_000,
        netFlowBtc1d: -468,
        volumeUsd1d: 640_000_000,
        aumUsd: 21_000_000_000,
        navPremiumPct: -0.01,
      },
    ],
  },
  liquidations: {
    dominantSide: 'longs',
    intensity0to100: 68,
    liquidationsLongUsdM: 184,
    liquidationsShortUsdM: 62,
    leverageSkew: 42,
  },
  trends: {
    query: 'bitcoin',
    timeframe: 'today 12-m',
    region: 'worldwide',
    interestScore0to100: 54,
    deltaPct: 12,
    divergesFromPrice: false,
  },
};

/**
 * Zwraca kolor akcentu skali natężenia likwidacji (inspirowany narastaniem intensywności/żółci).
 */
export function getLiquidationIntensityColor(intensity0to100: number): string {
  const clamped = Math.max(0, Math.min(100, intensity0to100));
  if (clamped >= 75) return '#facc15'; // wyraźny żółty przy silnym skupieniu lewaru / falach likwidacji
  if (clamped >= 45) return '#eab308'; // podwyższone natężenie
  if (clamped >= 20) return '#60a5fa'; // umiarkowane napięcie
  return '#64748b'; // spokojnie / niska presja
}

/**
 * Zamienia pakiet danych sieciowych, ETF, likwidacji i Google Trends
 * na listę IndicatorReading gotową do przekazania do evaluateConditionEngine().
 */
export function buildMarketIntelReadings(intel: MarketIntelSnapshot): IndicatorReading[] {
  // 1. Impuls ETF (oparty o 5-dniowy przepływ netto i udział w dziennej emisji)
  const etfScore = Math.max(-100, Math.min(100, intel.etf.liquidityImpactScore));
  const etfBias: SignalBias = etfScore > 12 ? 'bullish' : etfScore < -12 ? 'bearish' : 'neutral';

  // 2. Presja / przelewarowanie i likwidacje (uwaga: wysokie długie lewary w hossie lub duży napływ shortów w bessie)
  const liqBias: SignalBias =
    intel.liquidations.leverageSkew > 35 && intel.liquidations.intensity0to100 >= 60
      ? 'bearish'
      : intel.liquidations.leverageSkew < -35 && intel.liquidations.intensity0to100 >= 60
        ? 'bullish'
        : 'neutral';

  // 3. Ekonomia kopaczy / sieć BTC (rezerwy + hashrate + trudność)
  const minerBias: SignalBias =
    intel.network.minerReserveChangePct30d < -4 && intel.network.difficultyChangePct < -3
      ? 'bearish'
      : intel.network.hashrateEh > 0 && intel.network.minerReserveChangePct30d >= -2
        ? 'bullish'
        : 'neutral';

  // 4. Google Trends (uwaga tłumu — traktowana ostrożnie jako sygnał warunkowy)
  const trendsBias: SignalBias =
    intel.trends.interestScore0to100 >= 80 && intel.trends.divergesFromPrice
      ? 'bearish'
      : intel.trends.interestScore0to100 <= 25
        ? 'bullish'
        : 'neutral';

  const anchorRoleMap: Record<MarketRegime, 'anchor' | 'conditional_trigger' | 'observer'> = {
    apathy: 'conditional_trigger',
    accumulation: 'anchor',
    hype: 'anchor',
    distribution: 'conditional_trigger',
  };

  return [
    {
      id: 'intel-btc-etf-flow',
      name: 'Przepływy i płynność ETF BTC',
      bias: etfBias,
      strength: Math.abs(etfScore),
      reliability: 0.78,
      baseWeight: 1.25,
      roleByRegime: anchorRoleMap,
      requiresStructureConfirmation: true,
    },
    {
      id: 'intel-liquidations-leverage',
      name: 'Likwidacje i przelewarowanie',
      bias: liqBias,
      strength: intel.liquidations.intensity0to100,
      reliability: 0.72,
      baseWeight: 1.15,
      roleByRegime: {
        apathy: 'conditional_trigger',
        accumulation: 'observer',
        hype: 'anchor',
        distribution: 'anchor',
      },
      requiresStructureConfirmation: true,
    },
    {
      id: 'intel-btc-network-miners',
      name: 'Sieć BTC i rezerwy kopaczy',
      bias: minerBias,
      strength: Math.min(100, Math.max(15, Math.abs(intel.network.minerReserveChangePct30d) * 15 + 25)),
      reliability: 0.75,
      baseWeight: 1.0,
      roleByRegime: {
        apathy: 'anchor',
        accumulation: 'anchor',
        hype: 'observer',
        distribution: 'observer',
      },
      requiresStructureConfirmation: false,
    },
    {
      id: 'intel-google-trends',
      name: 'Google Trends (uwaga tłumu)',
      bias: trendsBias,
      strength: intel.trends.interestScore0to100,
      reliability: 0.55,
      baseWeight: 0.75,
      roleByRegime: {
        apathy: 'observer',
        accumulation: 'observer',
        hype: 'conditional_trigger',
        distribution: 'conditional_trigger',
      },
      requiresStructureConfirmation: true,
    },
  ];
}
