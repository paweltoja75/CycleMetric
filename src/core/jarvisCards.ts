/**
 * Karty aplikacji oczami JARVISA: jakie pozycje migawki i serie należą do każdej karty i jakie wykresy na niej są.
 * Z tej tabeli powstaje mapa (scripts/app/mapa.ts), identyfikatory `jv-` w HTML i test pokrycia (tests/jarvisExport.test.ts).
 * Nowa karta albo nowy wykres bez wpisu tutaj zatrzymuje testy. Karta bez danych dostaje `skip` z powodem.
 */
export type Engine = 'multi' | 'engine' | 'svg' | 'svg-touch' | 'html';

/** Gesty wpisane z kodu silników: multiChart.ts, chartEngine.ts, aggregateView.ts. */
export const GESTURES: Record<Engine, string[]> = {
  multi: ['jeden palec w bok: przesuwa w czasie', 'dwa palce: przybliżenie', 'dotknięcie: kursor z wartością', 'dwa szybkie dotknięcia: widok początkowy'],
  engine: ['jeden palec: przewija wykres', 'dwa palce: przybliżenie', 'przytrzymanie: kursor z ceną i datą', 'przeciągnięcie osi cen: skala w pionie', 'dwa szybkie dotknięcia osi cen: skala automatyczna'],
  svg: [],
  'svg-touch': ['przesunięcie palcem po wykresie: odczyt wartości'],
  html: [],
};

export interface CardChart {
  /** Dopisek do id: '' = główny wykres karty (`jv-riskchart`), '2' = kolejny (`jv-rates-2`). */
  n: '' | '2';
  engine: Engine;
  name: string;
  /** Element, w którym powstaje wykres. Po nim wykres dostaje stałe id. Dla `svg` i `html` id jest wpisane w szablonie karty. */
  host?: string;
  /** Oś X w datach. Tylko taki wykres da się ustawić na zakres dat. */
  time: boolean;
  series: string[];
  /** Pozycje przełącznika na karcie: klucz z kodu i serie, które wtedy widać. */
  modes?: Record<string, string[]>;
}
export interface CardDef { items?: string[]; series?: string[]; charts?: CardChart[]; skip?: string }

const multi = (host: string, name: string, series: string[], o: Partial<CardChart> = {}): CardChart => ({ n: '', engine: 'multi', name, host: `[data-${host}]`, time: true, series, ...o });
const each = (base: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${base}_${i}`);
const band = (base: string): string[] => [...each(base, 4), `${base}_mean`, `${base}_lo`, `${base}_hi`];
const years = (a: string): string[] => [...each(`year_${a}`, 5), `year_${a}_mean`];
const corr = (id: string): string[] => [30, 90, 180].map((w) => `corr_${id}_${w}`);
const AVERAGES = ['ma_20w', 'ma_21w', 'ma_50w', 'ma_200w', 'ma_50d', 'ma_100d', 'ma_200d'];
const QUANTILES = [1, 10, 25, 50, 75, 95, 99].map((q) => `quantile_${q}`);
const COMMODITY = ['dcoilwtico', 'dcoilbrenteu', 'dhoilnyh', 'dhhngsp', 'puranusdm', 'pcoppusdm', 'pnickusdm', 'ptinusdm', 'palumusdm'];
const STRESS = ['nfci', 'stlfsi4', 'bamlh0a0hym2', 'bamlh0a3hyc', 'sahmrealtime', 't10y3m', 'drtscilm', 'umcsent', 'usepuindxd', 't10yie', 'int_tax', 'debt_yoy', 'int_def', 'buffett', 'fed_neutral', 'claims_rise', 'energy_yoy', 'res_gdp', 'eputrade', 'epumonetary', 'epunatsec'].map((x) => `stress_${x}`);
const WAVES = { btc: ['wave_btc4'], polityczne: ['wave_pres', 'wave_pl'], koniunkturalne: ['wave_kitchin', 'wave_juglar', 'wave_howell', 'wave_kuznets'], dlugie: ['wave_kondratiew', 'wave_saeculum', 'wave_modelski'], benner: ['wave_benner'] };

/** Karty Startu (data-w w shell.js). */
export const START_CARDS: Record<string, CardDef & { nazwa: string; opis: string }> = {
  snow: { nazwa: 'Przycisk Kuli Śnieżnej', opis: 'Prowadzi do zamkniętego ekranu z prywatnymi kwotami.', skip: 'Sam przycisk bez danych. Ekran za nim jest zamknięty.' },
  morning: { nazwa: 'Rano w 30 s', opis: 'Skrót dnia: cena, ryzyko, mnożnik DCA i najbliższe wydarzenia.', items: ['morning', 'macro_events'] },
  asset: {
    nazwa: 'Główne aktywo', opis: 'Cena i wykres wybranego aktywa, zwykle BTC w dolarach.', items: ['btc_price', 'btc_changes', 'btc_dominance', 'crypto_cap'],
    charts: [{ n: '', engine: 'engine', name: 'Wykres głównego aktywa', host: '.as-host', time: true, series: ['btc_price', 'eth_price', 'btc_dominance', 'eth_dominance', 'usdt_dominance', 'total_cap', 'total2_cap', 'total3_cap', 'sp500', 'nasdaq', 'commodity_dcoilbrenteu', ...QUANTILES] }],
  },
  agg: {
    nazwa: 'Agregat rynku', opis: 'Jedna linia rynku światowego bez krypto: 0 to kryzys, 1 to dodruk i pompowanie.', items: ['aggregate', 'aggregate_pillars'],
    charts: [{ n: '', engine: 'svg-touch', name: 'Agregat rynku światowego', time: true, series: ['aggregate', 'risk_history', 'pillar_money', 'pillar_fed', 'pillar_stocks', 'pillar_credit', 'pillar_econ', 'pillar_infl'] }],
  },
  macro: {
    nazwa: 'Jastrząb czy gołąb', opis: 'Licznik polityki Fed: 0 to drogi pieniądz, 100 to tani pieniądz.', items: ['policy_stance'],
    charts: [{ n: '', engine: 'svg', name: 'Licznik polityki Fed', time: false, series: ['policy_stance'], modes: { data: ['policy_stance'], hist: ['policy_stance'], parts: ['policy_stance'] } }],
  },
  metrics: { nazwa: 'Ryzyko i faza cyklu', opis: 'Dwa kafelki: ryzyko BTC i miejsce w cyklu czteroletnim.', items: ['risk_price', 'risk_zone', 'cycle_clocks'] },
  riskscale: { nazwa: 'Skala ryzyka', opis: 'Pasek od 0 do 1 z dzisiejszym ryzykiem.', items: ['risk_price', 'risk_zone', 'risk_change'] },
  fng: { nazwa: 'Strach i chciwość', opis: 'Zegar nastroju rynku od 0 do 100.', items: ['fng'], series: ['fng'] },
  quick: { nazwa: 'Szybkie kafelki', opis: 'Najważniejsze liczby z aplikacji. Dotknięcie prowadzi do pełnej karty.', items: ['risk_price', 'risk_summary', 'risk_onchain', 'risk_liquidity', 'fng', 'alt_season', 'etf_flow', 'mvrv_z', 'net_liquidity'] },
  dca: { nazwa: 'Dynamic DCA', opis: 'Mnożnik zakupu na dziś i symulator ryzyka. Bez kwot.', items: ['dca_multiplier'] },
  avgs: { nazwa: 'Cykl i średnie', opis: 'Cena BTC na tle średnich i spadek od rekordu.', items: ['btc_averages', 'btc_from_ath'], series: ['ma_20w', 'ma_21w', 'ma_200w'] },
};

/** Karty z layout.ts i moduły spoza mapy (OUTSIDE). */
export const CARDS: Record<string, CardDef> = {
  // Kompas
  compass: { items: ['compass_verdict', 'risk_liquidity', 'risk_summary'], charts: [{ n: '', engine: 'svg', name: 'Ślad przypływu i łódki', time: false, series: ['compass_tide', 'compass_boat', 'liquidity_risk', 'dxy'] }] },
  memo: { items: ['memo'] },
  wycena: { items: ['risk_zone', 'btc_averages', 'dca_multiplier', 'btc_from_ath'] },
  poziomy: { items: ['observation_levels', 'network_value'] },
  kalkulator: { skip: 'Kalkulator: liczy z kwoty, którą sam wpiszesz.' },
  watch: { items: ['bottom_watch', 'top_watch', 'bottom_gauges'], series: ['cvdd', 'cbbi'] },
  academy: { skip: 'Stałe lekcje. JARVIS czyta je z repozytorium.' },
  know: { skip: 'Stałe notatki z konferencji. JARVIS czyta je z repozytorium.' },
  // Chart Lab
  chartlab: {
    items: ['btc_price', 'lab_markers', 'alert_lines'],
    charts: [{ n: '', engine: 'engine', name: 'Chart Lab', host: '.cl-host', time: true, series: ['btc_price', 'btc_week', 'eth_btc', ...AVERAGES, 'premium_200w', 'ma_200w_x3', 'lab_markers', 'lab_lines', 'risk_history', ...QUANTILES] }],
  },
  markers: { items: ['lab_markers'], series: ['lab_markers'] },
  // Ryzyko
  risknow: { items: ['risk_price', 'risk_zone', 'risk_change'] },
  riskchart: { items: ['risk_price', 'risk_regime', 'mean_reversion'], charts: [multi('rc-ch', 'Cena i ryzyko BTC', ['risk_history', 'btc_price', 'mri_history', 'regime_history'])] },
  sumhist: { items: ['risk_summary'], charts: [multi('sh-ch', 'Ryzyko łączne w czasie', ['risk_summary_history', 'btc_price'])] },
  riskhist: { items: ['btc_averages', 'premium_200w', 'power_law'], charts: [multi('rh-ch', 'Ryzyko, trend i średnia 200 tygodni', ['risk_history', 'premium_200w_rank', 'btc_price', 'powerlaw_fair', 'ma_200w', 'ma_200w_x3', 'premium_200w'])] },
  quantfan: { items: ['quantile_zone'], charts: [multi('qf-ch', 'Pasma kwantylowe', [...QUANTILES, 'btc_price'])] },
  riskbands: { items: ['risk_time_in_bands', 'risk_levels', 'risk_forward'] },
  heatmap: { charts: [{ n: '', engine: 'html', name: 'Mapa cieplna miesięcy', time: false, series: ['heatmap_risk', 'heatmap_return'], modes: { avg: ['heatmap_risk'], ret: ['heatmap_return'] } }] },
  riskdca: { items: ['dca_weighted_test'] },
  fng: { items: ['fng'], charts: [multi('fg-ch', 'Strach i chciwość na tle ceny', ['fng', 'etf_mood', 'btc_price'])] },
  interest: {
    items: ['interest', 'social_risk'],
    charts: [
      multi('in-ch', 'Zainteresowanie Bitcoinem', ['interest_monthly', 'interest_daily', 'interest_ai', 'btc_price']),
      multi('so-ch', 'Ryzyko społeczne', ['social_risk', 'btc_price'], { n: '2' }),
    ],
  },
  street: { items: ['street'], charts: [multi('st-ch', 'Ton prasy i oglądalność', ['street_tone', 'street_volume', 'street_views', 'btc_price'])] },
  capit: { items: ['capitulation'], charts: [multi('cp-ch', 'Cena po kapitulacji', ['capit_day_last', 'capit_day_median', 'capit_week_last', 'capit_week_median', 'volume_all'], { time: false, modes: { D: ['capit_day_last', 'capit_day_median'], W: ['capit_week_last', 'capit_week_median'] } })] },
  leverage: { items: ['leverage'], series: ['perp_share', 'cvd_spot', 'cvd_perp', 'dex_funding'], charts: [multi('lv-ch', 'Finansowanie i otwarte pozycje', ['funding', 'open_interest', 'long_short'])] },
  dvol: { items: ['dvol'], charts: [multi('dv-ch', 'Zmienność opcji i ceny', ['dvol', 'realized_vol'])] },
  expiries: { items: ['options_expiry'], series: ['options_calls', 'options_puts', 'options_maxpain'] },
  onchainrisk: { items: ['risk_onchain'], charts: [multi('or-ch', 'Ryzyko on-chain i cena', ['risk_onchain_history', 'btc_price', 'chain_risk_mvrv_zscore', 'chain_risk_mvrv', 'chain_risk_nupl', 'chain_risk_puell_multiple', 'chain_risk_sth_mvrv'])] },
  onchain: {
    items: ['mvrv_z', 'nupl', 'puell', 'realized_price'],
    charts: [multi('oc-ch', 'Wskaźniki on-chain i cena BTC', ['mvrv_z', 'nupl', 'puell', 'realized_price', 'btc_price'], { modes: {
      mvrv: ['mvrv_z', 'realized_price', 'btc_price'], activity: ['active_addresses'], gap: ['realized_gap'], below: ['realized_days_below'],
      term: ['terminal_price', 'balanced_price', 'cvdd'], cdd: ['cdd', 'realized_loss', 'old_coins'], whale: ['whales_10k', 'whales_1k', 'whales_100'],
    } })],
  },
  costbasis: { items: ['holder_costs', 'trend_filter'], charts: [multi('cb-ch', 'Koszt posiadaczy i cena', ['sth_cost', 'lth_cost', 'true_market_mean', 'realized_price', 'btc_price'], { modes: { cost: ['sth_cost', 'lth_cost', 'true_market_mean'], trend: ['trend_hold', 'trend_sth', 'trend_sma'] } })] },
  hashribbons: { items: ['hash_ribbons'], series: ['hash_vol', 'miner_breakeven'], charts: [multi('hr-ch', 'Moc sieci', ['hashrate', 'hash_30d', 'hash_60d'], { modes: { hash: ['hash_30d', 'hash_60d'], diff: ['difficulty', 'btc_price'] } })] },
  stables: { items: ['stablecoins', 'exchange_balance'], series: ['exchange_balance'], charts: [multi('st-ch', 'Podaż stablecoinów i cena BTC', ['stablecoins', 'stable_dominance', 'btc_price'])] },
  etf: {
    items: ['etf_flow', 'etf_total', 'cme_basis', 'treasuries'],
    charts: [multi('etf-ch', 'Przepływy ETF', ['etf_flow_day', 'etf_total', 'strategy_btc', 'btc_price'], { modes: { d: ['etf_flow_day'], w: ['etf_flow_week'], m: ['etf_flow_month'], 5: ['etf_flow_5'], 30: ['etf_flow_30'], basis: ['cme_basis'], holiday: ['etf_flow_holiday'], cot: ['cme_managers', 'cme_leveraged', 'btc_price'] } })],
  },
  altseason: { items: ['alt_season', 'eth'], charts: [multi('as-ch', 'Indeks altcoinów', ['alt_index', 'eth_price', 'eth_btc'], { modes: { index: ['alt_index'], adl: ['alt_breadth', 'btc_price'] } })] },
  altrisk: { items: ['alt_risk'] },
  // Makro
  liquidity: {
    items: ['net_liquidity', 'global_liquidity', 'money_supply', 'dollar', 'risk_liquidity'],
    charts: [multi('liq-ch', 'Płynność i cena BTC', ['net_liquidity', 'btc_price'], { modes: { net: ['net_liquidity'], global: ['global_liquidity'], risk: ['liquidity_risk'], stab: ['stablecoins'], m2: ['m2_yoy'], dxy: ['dollar', 'dxy'], dxyy: ['dollar_yoy'], y10: ['us10y'], hy: ['hy_spread'], tic: ['foreign_treasuries'], rrp: ['reverse_repo'], tb1: ['bill_gap'], dealers: ['dealers_yoy'], qt: ['qt_btc_1', 'qt_liquidity_1', 'qt_btc_2', 'qt_liquidity_2'] } })],
  },
  rates: {
    items: ['rates', 'credit_spreads', 'stable_yield'], series: ['sofr_futures', 'opportunity', 'usdt_yield', 'ai_capex', 'ai_debt'],
    charts: [
      multi('r-ch1', 'Polityka Fed i stopy', ['policy_stance', 'fed_rate', 'us2y', 'us5y', 'us10y'], { modes: { gap: ['rates_gap'], real: ['rates_real'], tp: ['rates_tp'], be: ['rates_be'], bill: ['rates_bill'], usdc: ['rates_usdc'], ai: ['rates_ai'] } }),
      multi('r-ch2', 'Spready kredytowe', ['hy_spread', 'ccc_spread'], { n: '2' }),
    ],
  },
  curve: {
    items: ['yield_curve', 'recession_prob'],
    charts: [
      { n: '', engine: 'svg', name: 'Kształt krzywej rentowności', time: false, series: ['curve_now', 'curve_1y', 'curve_3y'] },
      multi('yc-ch', 'Różnice rentowności w czasie', ['curve_10y2y', 'curve_10y3m', 'curve_5y2y', 'recession_prob'], { n: '2' }),
    ],
  },
  stress: { items: ['macro_stress'], series: STRESS },
  calendar: { items: ['macro_events', 'crypto_regulation'] },
  business: { items: ['business_cycle', 'labour_inflation'], series: ['sahm', 'unemployment', 'jobless_claims', 'cpi_yoy'], charts: [{ n: '', engine: 'svg', name: 'Zegar koniunktury USA', time: false, series: ['clock_growth', 'clock_inflation'] }] },
  correlation: {
    items: ['correlations', 'links', 'stocks'],
    charts: [
      multi('co-ch', 'Korelacja BTC z rynkami', [...corr('nasdaq'), ...corr('sp500'), ...corr('dollar'), ...corr('us10y')], { modes: { net: ['corr_nasdaq_90'], corr: ['corr_nasdaq_90', 'corr_sp500_90', 'corr_dollar_90', 'corr_us10y_90', 'beta_asymmetry', 'vix', 'banks_sp500'], days: ['btc_price', 'sp500'], ath: ['btc_price', 'sp500', 'sp500_200w', 'nasdaq'] } }),
      { n: '2', engine: 'svg', name: 'Sieć powiązań rynków', time: false, series: ['corr_nasdaq_90', 'corr_sp500_90', 'corr_dollar_90', 'corr_us10y_90'] },
    ],
  },
  gold: { items: ['gold'], charts: [multi('g-ch', 'Siła względem złota i akcji', ['btc_gold', 'nasdaq_gold', 'sp500_gold', 'gold'], { modes: { gold: ['btc_gold', 'nasdaq_gold', 'sp500_gold'], stocks: ['btc_sp500', 'btc_nasdaq', 'btc_dow', 'gold_sp500'], real: ['btc_real', 'nasdaq_real', 'sp500_real', 'gold_real', 'dollar_power'] } })] },
  commodities: {
    items: ['commodities'], series: [...COMMODITY.flatMap((c) => [`commodity_${c}`, `commodity_risk_${c}`]), 'commodity_risk_gold'],
    charts: [multi('cm-ch', 'Proporcje surowców', ['copper_gold', 'oil_gold', 'us10y_fair', 'gold_fair'], { modes: { 'cu-au': ['copper_gold', 'us10y_fair'], 'oil-au': ['oil_gold'], 'au-fair': ['gold', 'gold_fair'], 'btc-au': ['btc_gold_monthly'], 'btc-xle': ['btc_energy'] } })],
  },
  bottomorder: { items: ['bottom_order'], series: ['soxx', 'sp500', 'btc_gold'] },
  // Cykle
  where: { items: ['cycle_clocks', 'cycle_phase', 'risk_regime'] },
  analog: { items: ['analog'], charts: [multi('an-ch', 'Dziś na tle podobnego okresu', ['analog_now', 'analog_1', 'analog_2', 'analog_3'], { time: false })] },
  cycleclock: { items: ['cycle_phase', 'cycle_dates'] },
  cycles: {
    items: ['cycle_dates', 'cycle_return'],
    charts: [multi('cy-ch', 'Porównanie cykli BTC', band('cycle_halving'), { time: false, modes: {
      halving: band('cycle_halving'), bottom: band('cycle_bottom'), top: band('cycle_top'), 'year-btc': years('btc'), 'year-spx': years('spx'), 'year-ndx': years('ndx'), 'year-dxy': years('dxy'),
      fed: [...each('fed_cycle', 4), 'fed_hike_median'], arr: ['cagr4_btc', 'cagr4_nasdaq', 'cagr4_sp500', 'cagr4_gold', 'cagr4_m2'],
    } })],
  },
  drawdown: { items: ['cycle_drawdown'], charts: [multi('dd-ch', 'Obsunięcie od szczytu cyklu', each('drawdown', 4), { time: false })] },
  loukas: { items: ['loukas_cycles'], charts: [multi('lk-ch', 'Cena BTC i dołki cykli', ['btc_price'])] },
  midterm: { items: ['midterm_buying', 'presidential_cycle'], charts: [multi('xmas-chart', 'Cena wokół Świąt', ['btc', 'eth', 'bnb', 'xrp', 'sol', 'doge', 'ada', 'ltc', 'link', 'trx', 'avax'].map((x) => `xmas_${x}`), { time: false })] },
  midtermmonths: { items: ['midterm_months'], series: ['midterm_months'] },
  season: { items: ['season', 'death_cross'] },
  waves: { items: ['cycle_waves', 'real_estate_cycle'], charts: [multi('wv-ch', 'Fale cykli', Object.values(WAVES).flat(), { modes: WAVES })] },
  mapa: { items: ['cycle_waves', 'long_cycles', 'benner'] },
  // Raporty
  brief: { skip: 'Własne notatki i tezy. Są prywatne.' },
  monthly: { items: ['monthly_report'] },
  scenarios: { items: ['cowen_odds', 'expert_scenarios'], charts: [{ n: '2', engine: 'svg', name: 'Nastrój Cowena: tygodnie i cały cykl', time: true, series: ['cowen_mood_weeks', 'cowen_mood_cycle'] }] },
  replaygame: { skip: 'Gra treningowa. Podpowiedź zepsułaby zabawę.' },
  replay: { skip: 'Trening na starych świecach. Dane to historia ceny BTC, którą JARVIS ma w serii btc_price.' },
  bot: { items: ['bot'], charts: [multi('bot-ch', 'Decyzje bota na wykresie BTC', ['bot_decisions', 'btc_price'])] },
  // Więcej
  kulabtn: { skip: 'Sam przycisk bez danych. Ekran za nim jest zamknięty.' },
  strategy: { skip: 'Ustawienia strategii i profil inwestora. Są prywatne.' },
  notify: { items: ['alert_rules', 'alert_lines'] },
  workspace: { skip: 'Ustawienia widoku, bez danych.' },
  datacard: { skip: 'Stan źródeł danych i klucze API. Czas danych ma każda pozycja migawki.' },
  changelog: { skip: 'Stała lista zmian. JARVIS czyta ją z repozytorium.' },
  helpcard: { skip: 'Stały tekst pomocy. JARVIS czyta go z repozytorium.' },
  // Poza mapą układu
  aggregate: { items: ['aggregate', 'aggregate_pillars'], series: ['aggregate'] },
  update: { skip: 'Pasek o nowej wersji aplikacji.' },
  alerts: { items: ['bottom_watch', 'top_watch', 'risk_onchain', 'leverage'] },
  morning: { items: ['morning'] },
  'fng-gauge': { items: ['fng'], series: ['fng'] },
  quick: { items: ['risk_summary', 'risk_price'] },
  policy: { items: ['policy_stance'], series: ['policy_stance'] },
  datacenter: { skip: 'Stan źródeł danych i klucze API.' },
  backup: { skip: 'Kopia zapasowa zawiera Kulę Śnieżną. Jest zamknięta.' },
  longcycles: { items: ['long_cycles'] },
  horizon: { skip: 'Kalkulator: liczy z kwoty, którą sam wpiszesz.' },
  metcalfe: { items: ['network_value'], series: ['active_addresses'] },
  sthregime: { items: ['trend_filter', 'holder_costs'] },
  cyclelevels: { items: ['cycle_dates', 'cycle_drawdown'] },
  jarvis: { skip: 'Przełączniki zgód dla JARVISA.' },
  holdadd: { skip: 'Kula Śnieżna.' },
  snowchart: { skip: 'Kula Śnieżna.' },
  snow: { skip: 'Kula Śnieżna.' },
  mydca: { skip: 'Kula Śnieżna.' },
  ledger: { skip: 'Kula Śnieżna.' },
  lifegoals: { skip: 'Kula Śnieżna.' },
  goals: { skip: 'Kula Śnieżna.' },
};

/** Moduły rysowane wewnątrz innych kart. */
export const NESTED: Record<string, string> = { capit: 'watch', longcycles: 'mapa', metcalfe: 'poziomy', cyclelevels: 'poziomy', horizon: 'kalkulator', sthregime: 'wycena' };

/** Stałe id ekranów (podzakładek). Raz nadane nie zmieniają się między wersjami, bo zna je JARVIS. */
export const SCREENS: Record<string, string> = {
  start: 'jv-start', teraz: 'jv-teraz', dno: 'jv-dno', akademia: 'jv-akademia', lab: 'jv-lab', ryzyko: 'jv-ryzyko', sentyment: 'jv-sentyment',
  onchain: 'jv-onchain-etf', alty: 'jv-alty', plynnosc: 'jv-plynnosc', kalendarz: 'jv-kalendarz', rynki: 'jv-rynki', gdzie: 'jv-gdzie', btc: 'jv-cykle-btc',
  mapa: 'jv-mapa-cykli', notatki: 'jv-notatki', trening: 'jv-trening', all: 'jv-wiecej',
};
const mainChart = (c?: CardDef): boolean => !!c?.charts?.some((x) => x.n === '');
/** Główny wykres ma krótkie id (`jv-riskchart`), a otaczająca go karta dopisek `-karta`. */
export const cardId = (key: string): string => `jv-${key}${mainChart(CARDS[key]) ? '-karta' : ''}`;
export const startId = (key: string): string => `jv-start-${key}${mainChart(START_CARDS[key]) ? '-karta' : ''}`;
export const chartId = (key: string, c: CardChart): string => `jv-${key}${c.n ? `-${c.n}` : ''}`;
export const startChartId = (key: string, c: CardChart): string => chartId(`start-${key}`, c);
export const switchId = (sw: string): string => `jv-sw-${sw}`;
