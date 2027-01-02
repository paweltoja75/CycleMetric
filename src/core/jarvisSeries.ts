/**
 * Serie wykresów dla JARVISA: jawna lista id. Liczymy je z danych aplikacji, a nie z narysowanego obrazu,
 * więc karta nie musi być otwarta. Dane, które aplikacja pobiera dopiero po otwarciu karty, dołączają po pobraniu.
 *
 * Zasady:
 * - nie importuj modułów z features/portfolio, widgetSnapshot ani aiExport (pilnuje tego test),
 * - brak danych = pusta seria, która nie trafia do JARVISA. Niczego nie zmyślamy,
 * - wykresy z osią „dni od…” podajemy z prawdziwą datą każdego punktu.
 */
import type { Point } from '../math/stats';
import { ratioSeries, rollingBetaAsymmetry, rollingCorrelation, yoy } from '../math/stats';
import { drawdownPath, midtermMonths } from '../math/compass';
import { clockTrail, sahmSeries } from '../math/businessCycle';
import { CAPIT_DAILY, CAPIT_WEEKLY, findCapitulations, type CapitEvent } from '../math/capitulation';
import { calculateChristmasWindow } from '../math/christmasWindow';
import { assetRisk, COMMODITIES, fairYieldFromRatio, monthly, ratioMonthly } from '../math/commodities';
import { hashVolSeries, premium200w, premiumPercentileSeries, rollingCagr } from '../math/cycleMetrics';
import { anchorOf, cycleSeries, detectCycles, HALVINGS, type Anchor } from '../math/cycleStats';
import { WAVES, waveValue } from '../math/cycleWaves';
import { fedTurns, trajectory } from '../math/fedCycles';
import { hashRibbons } from '../math/hashRibbons';
import { monthGrid } from '../math/heatmap';
import { globalLiquidity, netLiquidity } from '../math/liquidity';
import { derived, STRESS } from '../math/macroStress';
import { stanceHistory } from '../math/linkNodes';
import { powerLawFair } from '../math/powerLaw';
import { bandSeries, BANDS } from '../math/quantileFan';
import { summaryHistory, SUM_WEIGHTS } from '../math/riskTools';
import { dxyState, opportunitySeries, pathBand, pathFrom, QT_PERIODS, weeklySums } from '../math/signals2112';
import { dist200w, etfSentiment, monthlyDaysBelow, monthlySums, smaSeries } from '../math/signals2212';
import { balancedPrice, breakEvenSeries, goldFair, smooth } from '../math/signals2412';
import { rollingDays } from '../math/signals2612';
import { stableDominance } from '../math/stablecoins';
import { recessionProbSeries, curveAt, TENORS } from '../math/yieldCurve';
import { realizedVol } from '../math/vol';
import { WORLD } from '../math/worldPulse';
import { yearAverage, yearSeries } from '../math/yearCompare';
import { COMPONENTS } from '../math/onchainRisk';
import { cachedAlt } from './altData';
import { chainRiskNow } from './chainRisk';
import { altDaily, HOLIDAY_ALTS } from './altHoliday';
import { cachedAggVolume } from './aggVolume';
import { cachedBigTech } from './bigTechCapex';
import { BOT_TYPES, cachedBot, dayT } from './botData';
import { cachedCbbi, cachedExBal, cachedDifficulty, cachedHashrate, cachedStables, cachedWooCvdd } from './chainExtra';
import { cachedBasis } from './cmeBasis';
import { cot, dexFunding, flow } from './extraFeeds';
import { cvd, medianPath, perpShare } from '../math/signals0201';
import { allHikes } from '../features/cycles/fedCycleView';
import { moodSeries } from './cowenOdds';
import { cachedDvol, cachedOptions } from './deribit';
import { cachedEquity } from './equityData';
import { globalSeries } from './globalHistory';
import { cachedInterest, cachedInterestMonthly, cachedWikiMonthly } from './interestData';
import { cachedMetcalfe } from './metcalfeData';
import { extraSeries } from './onchainExtra';
import { cachedPair } from './pairData';
import { realizedHistory } from './realized';
import { activeRisk } from './riskSelect';
import { cachedSofr } from './sofrFutures';
import { getData } from './store';
import { cachedStableYield } from './stableYield';
import { cachedStreet, streetHistory } from './streetData';
import { treasuryHistory } from './treasuryData';
import { trailPoints } from '../features/compass/compassView';
import { analogsNow } from '../features/cycles/analogView';
import { pubDates } from '../features/macro/events';
import { diff } from '../features/macro/curveView';
import { deflate, dollarPower } from '../features/macro/goldView';
import { billGap, liqRiskHistory, yoyDaily } from '../features/macro/liquidityView';
import { extraPts } from '../features/macro/ratesView';
import { mriNow } from '../features/risk/mriNow';
import { gapSeries, holidayFlows, rolling5 } from '../features/risk/onchainView';
import { regimeNow } from '../features/risk/regimeNow';
import { summaryNow } from '../features/risk/summaryNow';
import { compareFrom, sma100 } from '../features/risk/trendView';
import { cached as cachedLev } from '../features/sentiment/leverageView';
import { cachedFng } from '../features/sentiment/fngView';
import { socialSeries } from '../features/sentiment/crowdSignals';
import { history } from '../features/start/aggregateView';
import { getMarkers } from '../ui/chart/chartBridge';
import { lineLevels, type DrawingLite } from '../features/notify/notifyPlan';

const DAY = 86_400_000;
export interface SeriesDef { id: string; name: string; unit: string; note: string; pts: () => Point[] }

const M = (id: string): Point[] => getData().macro?.[id]?.pts ?? [];
const S = (id: string): Point[] => getData().onchain?.series[id] ?? [];
const C = (): Point[] => getData().closes;
const goldD = (): Point[] => (cachedPair('XAU/USD', '1d')?.rows ?? []).map((k) => [k[0], k[4]] as Point);
const goldW = (): Point[] => { const w = (cachedPair('XAU/USD', '1w')?.rows ?? []).map((k) => [k[0], k[4]] as Point); return w.length ? w : goldD(); };
const scale = (p: Point[], k: number): Point[] => p.map(([t, v]) => [t, v * k]);
const risk = (): Point[] => { const D = getData(); return D.daily.length ? activeRisk(D.daily, D.weekly, D.price)?.series ?? [] : []; };
const net = (): Point[] => netLiquidity(M('WALCL'), M('WTREGEN'), M('RRPONTSYD'));
const weeklyPts = (): Point[] => getData().weekly.map((k) => [Math.min(Date.now(), k[0] + 7 * DAY), k[4]] as Point);
const weeklyMa = (n: number, ema = false): Point[] => {
  const w = weeklyPts(), out: Point[] = [];
  if (!ema) { for (let i = n - 1; i < w.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += w[j][1]; out.push([w[i][0], s / n]); } return out; }
  if (w.length < n) return out;
  let e = w.slice(0, n).reduce((a, p) => a + p[1], 0) / n;
  out.push([w[n - 1][0], e]);
  for (let i = n; i < w.length; i++) { e = (w[i][1] * 2) / (n + 1) + e * (1 - 2 / (n + 1)); out.push([w[i][0], e]); }
  return out;
};
const commodity = (id: string): Point[] => (id === 'GOLD' ? monthly(goldW()) : id.startsWith('P') ? M(id) : monthly(M(id)));

/** Zmiana od początku cyklu ze średnią zamkniętych cykli, z prawdziwymi datami. `back`: 0 = bieżący cykl. */
const cycleAt = (a: Anchor, back: number) => (): Point[] => {
  const all = detectCycles(C()), c = all[all.length - 1 - back], o = c && anchorOf(c, a);
  return o ? cycleSeries(C(), c, a).map(([d, v]) => [o.t + d * DAY, v] as Point) : [];
};
const cycleMean = (a: Anchor, k: 'mean' | 'lo' | 'hi') => (): Point[] => {
  const all = detectCycles(C()), cur = all[all.length - 1], o = cur && anchorOf(cur, a);
  const b = pathBand(all.filter((c) => c.complete).map((c) => cycleSeries(C(), c, a)));
  return b && o ? b[k].map(([d, v]) => [o.t + d * DAY, v] as Point) : [];
};
type YA = 'btc' | 'spx' | 'ndx' | 'dxy';
const yearSrc = (a: YA): Point[] => (a === 'btc' ? C() : a === 'spx' ? M('SP500') : a === 'ndx' ? M('NASDAQCOM') : cachedEquity('DXY').length ? cachedEquity('DXY') : M('DTWEXBGS'));
const yearAt = (a: YA, back: number) => (): Point[] => {
  const y = new Date().getUTCFullYear() - back, s = yearSeries(yearSrc(a)).find((x) => x.year === y);
  return s ? s.pts.map(([d, v]) => [Date.UTC(y, 0, 1) + d * DAY, (v - 1) * 100] as Point) : [];
};
const yearMean = (a: YA) => (): Point[] => {
  const y = new Date().getUTCFullYear(), m = yearAverage(yearSeries(yearSrc(a)).filter((x) => x.complete).slice(-4));
  return m ? m.mean.map(([d, v]) => [Date.UTC(y, 0, 1) + d * DAY, (v - 1) * 100] as Point) : [];
};
const xmas = (src: () => Point[]) => (): Point[] =>
  calculateChristmasWindow(src()).series.filter((s) => s.isMidterm).flatMap((s) => s.pts.map(([d, v]) => [Date.UTC(s.year, 11, 25) + d * DAY, v] as Point));
const capit = (tf: 'D' | 'W', k: 'last' | 'median') => (): Point[] => {
  const D = getData(), rows = tf === 'D' ? D.daily : D.weekly, o = tf === 'D' ? { ...CAPIT_DAILY, splitAt: Date.UTC(2017, 7, 17) } : CAPIT_WEEKLY;
  if (rows.length < o.win + 10) return [];
  const ev = findCapitulations(rows, o), e = ev[ev.length - 1], step = tf === 'D' ? DAY : 7 * DAY;
  if (!e) return [];
  if (k === 'last') return rows.slice(e.idx, e.idx + o.depthWin + 1).map((c) => [c[0], (c[4] / e.close - 1) * 100] as Point);
  const done = ev.filter((x) => x.complete), out: Point[] = [];
  for (let b = 0; b <= o.depthWin; b++) {
    const v = done.map((x: CapitEvent) => rows[x.idx + b] && (rows[x.idx + b][4] / x.close - 1) * 100).filter((x): x is number => x != null && Number.isFinite(x)).sort((x, y) => x - y);
    if (v.length) out.push([e.t + b * step, v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2]);
  }
  return out;
};
const waveMonthly = (id: string) => (): Point[] => {
  const w = WAVES.find((x) => x.id === id), y0 = new Date().getUTCFullYear(), out: Point[] = [];
  if (w) for (let m = -240; m <= 120; m += 2) { const t = Date.UTC(y0, m, 1); out.push([t, waveValue(w.turns, y0 + m / 12) * 100]); }
  return out;
};
const summary = (): Point[] => {
  const D = getData(), r = risk();
  if (!r.length) return [];
  const f = cachedFng()?.pts ?? [], cur = D.ext?.fng?.value, soc = socialSeries();
  const s = summaryHistory(r, chainRiskNow()?.series ?? [], cur != null && f.length ? [...f.slice(0, -1), [Date.now(), cur] as Point] : f, SUM_WEIGHTS, soc.parts === 3 ? soc.s : []);
  const n = summaryNow().total;
  if (s.length && n != null && Date.now() - s[s.length - 1][0] < 2 * DAY) s[s.length - 1] = [s[s.length - 1][0], n];
  return s;
};
const fair = (k: number) => (): Point[] => { const D = C(), out: Point[] = []; if (D.length) for (let t = D[0][0]; t <= Date.now() + 365 * DAY; t += 14 * DAY) out.push([t, powerLawFair(t) * k]); return out; };
const curve = (daysAgo: number) => (): Point[] => {
  const last = M('DGS10').at(-1)?.[0];
  if (!last) return [];
  const v = curveAt((id) => getData().macro?.[id]?.pts, last - daysAgo * DAY), d = new Date(last);
  return TENORS.flatMap((x, i) => (v[i] == null ? [] : [[Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + x.months, d.getUTCDate()), v[i]!] as Point]));
};
const expiry = (k: 'callOi' | 'putOi' | 'maxPain') => (): Point[] => (cachedOptions()?.expiries ?? []).flatMap((e) => (e[k] == null ? [] : [[e.exp, e[k]!] as Point]));
const drawings = (): DrawingLite[] => { try { return JSON.parse(localStorage.getItem('cm_drawings_v1') || '[]') as DrawingLite[]; } catch { return []; } };
/** Poziome linie z Chart Lab na BTC/USD: te same, przy których działa alert ceny. Każda jako odcinek od pierwszego punktu do dziś. */
export const labLines = (): number[] => { try { return lineLevels(drawings()); } catch { return []; } };
const anyLine = (): Point[] => {
  // ukośne linie i odcinki: punkty zaczepienia w kolejności dat; tylko BTC/USD, bez opisów (opis może zawierać kwotę)
  try { return drawings().filter((d) => d?.type !== 'hline' && (!d.pair || d.pair === 'BTC/USD')).flatMap((d) => (d.pts ?? []) as Array<{ t?: number; p?: number }>).filter((x) => Number.isFinite(x?.t) && Number.isFinite(x?.p)).map((x) => [x.t!, x.p!] as Point); } catch { return []; }
};

const d = (id: string, name: string, unit: string, note: string, pts: () => Point[]): SeriesDef => ({ id, name, unit, note, pts });
const ANCH: Array<[Anchor, string]> = [['halving', 'od halvingu'], ['bottom', 'od dna'], ['top', 'od szczytu']];
const BACK = ['bieżący', 'poprzedni', 'dwa wcześniej', 'trzy wcześniej'];
const YEARS: Array<[YA, string]> = [['btc', 'BTC'], ['spx', 'S&P 500'], ['ndx', 'Nasdaq'], ['dxy', 'Dolar']];

export const SERIES: SeriesDef[] = [
  // --- BTC i średnie ---
  d('btc_price', 'Cena BTC', 'USD', 'Dzienne zamknięcia BTC. Tło większości wykresów.', C),
  d('btc_week', 'Cena BTC tygodniowo', 'USD', 'Zamknięcia tygodni, tak patrzy się na cykle.', weeklyPts),
  d('ma_20w', 'Średnia 20 tygodni', 'USD', 'Dolna część wstęgi hossy. Cena nad nią to zwykle hossa.', () => weeklyMa(20)),
  d('ma_21w', 'Średnia EMA 21 tygodni', 'USD', 'Druga linia wstęgi hossy.', () => weeklyMa(21, true)),
  d('ma_50w', 'Średnia 50 tygodni', 'USD', 'Średni trend. Jej utrata zwykle oznacza bessę.', () => weeklyMa(50)),
  d('ma_200w', 'Średnia 200 tygodni', 'USD', 'Historyczna podłoga bess.', () => weeklyMa(200)),
  d('ma_50d', 'Średnia 50 dni', 'USD', 'Krótki trend na wykresie BTC.', () => smaSeries(C(), 50)),
  d('ma_100d', 'Średnia 100 dni', 'USD', 'Poziom używany w strategii trendu.', sma100),
  d('ma_200d', 'Średnia 200 dni', 'USD', 'Długi trend. Cena nad nią to rynek wzrostowy.', () => smaSeries(C(), 200)),
  d('eth_price', 'Cena ETH', 'USD', 'Dzienne zamknięcia ETH, gdy aplikacja je pobrała.', () => (cachedPair('ETH/USD', '1d')?.rows ?? []).map((k) => [k[0], k[4]])),
  d('eth_btc', 'ETH do BTC', 'BTC', 'Spada, gdy ETH przegrywa z BTC.', () => ratioSeries((cachedPair('ETH/USD', '1d')?.rows ?? []).map((k) => [k[0], k[4]]), C())),
  ...([['BTC.D', 'btc_dominance', 'Dominacja BTC', '%', 'Udział BTC w rynku krypto. Rośnie, gdy pieniądze uciekają z altcoinów.'], ['ETH.D', 'eth_dominance', 'Dominacja ETH', '%', 'Udział ETH w rynku krypto.'], ['USDT.D', 'usdt_dominance', 'Dominacja USDT', '%', 'Rośnie, gdy inwestorzy uciekają do gotówki.'],
    ['TOTAL', 'total_cap', 'Kapitalizacja rynku krypto', 'mld USD', 'Wartość wszystkich kryptowalut.'], ['TOTAL2', 'total2_cap', 'Kapitalizacja bez BTC', 'mld USD', 'Wartość altcoinów razem z ETH.'], ['TOTAL3', 'total3_cap', 'Kapitalizacja bez BTC i ETH', 'mld USD', 'Wartość mniejszych altcoinów.']] as const)
    .map(([k, id, n, u, note]) => d(id, n, u, note, () => globalSeries(k).map((r) => [r[0], r[4]] as Point))),
  // --- Chart Lab ---
  d('lab_markers', 'Markery z Chart Lab', '', 'Daty zaznaczone na wykresie. Wartość to numer markera, opis jest w migawce pod tym samym id.', () => getMarkers().filter((m) => m.on).map((m, i) => [m.t, i + 1])),
  d('lab_lines', 'Linie ukośne z Chart Lab', 'USD', 'Punkty zaczepienia linii narysowanych na BTC. Poziome linie są w migawce.', anyLine),
  // --- ryzyko ---
  d('risk_history', 'Ryzyko w czasie', '0-1', '0 = historycznie tanio, 1 = historycznie drogo. Model wybrany w Ustawieniach.', risk),
  d('risk_summary_history', 'Ryzyko łączne w czasie', '0-1', '50% cena, 30% on-chain, 20% nastroje. 0 = tanio, 1 = drogo.', summary),
  d('risk_onchain_history', 'Ryzyko on-chain w czasie', '0-1', 'Średnia pięciu wskaźników z sieci. Poniżej 0,1 to strefa dna.', () => chainRiskNow()?.series ?? []),
  d('mri_history', 'Mean Reversion Index', '0-1', 'Jak daleko cena odjechała od swoich kotwic. Nisko = blisko dna.', () => mriNow()?.series ?? []),
  d('regime_history', 'Reżim ryzyka', '0-1', 'Poniżej 0,33 niski, od 0,60 wysoki.', () => regimeNow()?.series ?? []),
  d('powerlaw_fair', 'Trend Power Law', 'USD', 'Długoterminowy trend ceny BTC, z przyszłym rokiem.', fair(1)),
  d('premium_200w', 'Premia nad średnią 200 tygodni', '%', 'O ile procent cena jest nad średnią 200 tygodni.', () => premium200w(weeklyPts()).series),
  d('premium_200w_rank', 'Percentyl premii 200W', '0-1', 'Jak wysoka jest premia na tle historii. 1 = najwyżej.', () => premiumPercentileSeries(premium200w(weeklyPts()).series)),
  d('ma_200w_x3', 'Trzykrotność średniej 200 tygodni', 'USD', 'Poziom, przy którym rynek bywał rozgrzany.', () => scale(weeklyMa(200), 3)),
  ...BANDS.map((b) => d(`quantile_${b.q}`, `Pasmo kwantylowe ${b.label}`, 'USD', `Poniżej tej linii cena BTC była przez ok. ${b.q}% historii. Sięga rok w przyszłość.`, () => { const c = C(); return c.length ? bandSeries(c[0][0], Date.now() + 365 * DAY, 14).find((x) => x.band.q === b.q)?.pts ?? [] : []; })),
  d('heatmap_risk', 'Średnie ryzyko w miesiącu', '0-1', 'Kolory mapy cieplnej: jeden punkt na miesiąc.', () => grid('avg')),
  d('heatmap_return', 'Zmiana BTC w miesiącu', '%', 'Mapa cieplna zwrotów: jeden punkt na miesiąc.', () => grid('ret')),
  // --- nastroje i instrumenty pochodne ---
  d('fng', 'Strach i chciwość', '0-100', '0 = skrajny strach, 100 = skrajna chciwość.', () => cachedFng()?.pts ?? []),
  d('etf_mood', 'Nastrój ETF 14 dni', '%', 'Jaka część ruchu w funduszach to napływy. 50% = równowaga.', () => etfSentiment(S('etf-flow-btc'))),
  d('interest_monthly', 'Zainteresowanie Bitcoinem', 'wyświetlenia', 'Odsłony hasła Bitcoin w Wikipedii na miesiąc. Bieżący, niepełny miesiąc pominięty.', () => (cachedInterestMonthly()?.pts ?? []).slice(0, -1)),
  d('interest_daily', 'Zainteresowanie Bitcoinem dziennie', 'wyświetlenia', 'Odsłony hasła Bitcoin w Wikipedii dzień po dniu.', () => cachedInterest()?.pts ?? []),
  d('interest_ai', 'Zainteresowanie sztuczną inteligencją', 'wyświetlenia', 'Odsłony hasła o AI na miesiąc, dla porównania z Bitcoinem.', () => (cachedWikiMonthly('Artificial_intelligence')?.pts ?? []).slice(0, -1)),
  d('social_risk', 'Ryzyko społeczne', '0-1', 'Uwaga tłumu. Poniżej 0,1 to apatia, wysoko to euforia.', () => socialSeries().s),
  d('street_tone', 'Ton prasy o Bitcoinie', '', 'Ujemny = prasa pisze negatywnie.', () => cachedStreet()?.tone ?? []),
  d('street_volume', 'Ilość tekstów o Bitcoinie', '%', 'Udział artykułów o Bitcoinie w prasie.', () => cachedStreet()?.vol ?? []),
  d('street_views', 'Oglądalność kanałów krypto', 'wyświetlenia', 'Suma median wyświetleń nowych filmów z kanałów o krypto.', streetHistory),
  d('capit_day_last', 'Ostatnia kapitulacja, dni', '%', 'Zmiana ceny od zamknięcia świecy kapitulacji.', capit('D', 'last')),
  d('capit_day_median', 'Typowa droga po kapitulacji, dni', '%', 'Mediana z historii, nałożona na daty ostatniej kapitulacji.', capit('D', 'median')),
  d('capit_week_last', 'Ostatnia kapitulacja, tygodnie', '%', 'Zmiana ceny od tygodnia kapitulacji.', capit('W', 'last')),
  d('capit_week_median', 'Typowa droga po kapitulacji, tygodnie', '%', 'Mediana z historii, nałożona na daty ostatniej kapitulacji.', capit('W', 'median')),
  d('volume_all', 'Wolumen BTC ze wszystkich giełd', 'USD', 'Dzienny obrót BTC.', cachedAggVolume),
  d('funding', 'Finansowanie kontraktów', '% rocznie', 'Wysokie = tłum gra na wzrost na kredyt.', () => cachedLev()?.funding ?? []),
  d('perp_share', 'Udział kontraktów w obrocie', '%', 'Wysoko = ruchy napędza dźwignia.', () => perpShare(flow.cached()?.spot ?? [], flow.cached()?.perp ?? [])),
  d('cvd_spot', 'Zakupy minus sprzedaż monet', 'mld USD', 'CVD: suma od roku, Binance.', () => cvd(flow.cached()?.spot ?? [])),
  d('cvd_perp', 'Zakupy minus sprzedaż kontraktów', 'mld USD', 'CVD: suma od roku, Binance.', () => cvd(flow.cached()?.perp ?? [])),
  d('dex_funding', 'Finansowanie na Hyperliquid', '% rocznie', 'Giełda zdecentralizowana, ostatni tydzień.', () => dexFunding.cached() ?? []),
  d('open_interest', 'Otwarte pozycje', 'mld USD', 'Ile pieniędzy stoi w kontraktach na BTC.', () => cachedLev()?.oi ?? []),
  d('long_short', 'Stosunek long do short', '', 'Powyżej 1 więcej kont gra na wzrost.', () => cachedLev()?.ls ?? []),
  d('dvol', 'Zmienność DVOL', '%', 'Jakiej zmienności spodziewa się rynek opcji.', () => cachedDvol()?.pts ?? []),
  d('realized_vol', 'Zmienność zrealizowana 30 dni', '%', 'Jak bardzo cena naprawdę skakała.', () => realizedVol(C(), 30)),
  d('options_calls', 'Opcje kupna według wygasania', 'BTC', 'Data to dzień wygaśnięcia, wartość to otwarte pozycje.', expiry('callOi')),
  d('options_puts', 'Opcje sprzedaży według wygasania', 'BTC', 'Data to dzień wygaśnięcia, wartość to otwarte pozycje.', expiry('putOi')),
  d('options_maxpain', 'Max pain według wygasania', 'USD', 'Cena, przy której kupujący opcje tracą najwięcej.', expiry('maxPain')),
  // --- on-chain i ETF ---
  d('mvrv_z', 'MVRV Z-Score', '', 'Poniżej 0 to historyczne dna, powyżej 6 szczyty.', () => S('mvrv-zscore')),
  d('nupl', 'NUPL', '', 'Ujemny = kapitulacja, powyżej 0,75 = euforia.', () => S('nupl')),
  d('puell', 'Puell Multiple', '', 'Nisko = kopacze pod presją, często blisko dna.', () => S('puell-multiple')),
  d('realized_price', 'Cena realizowana', 'USD', 'Średni koszt wszystkich monet.', () => { const r = realizedHistory(); return r.length ? r : S('realized-price'); }),
  d('realized_gap', 'Luka do ceny realizowanej', '%', 'O ile cena jest nad średnim kosztem monet.', gapSeries),
  d('realized_days_below', 'Dni pod ceną realizowaną', 'dni', 'Ile dni w miesiącu cena była pod średnim kosztem.', () => monthlyDaysBelow(C(), realizedHistory())),
  d('active_addresses', 'Aktywne adresy, średnia 30 dni', 'adresy', 'Ile adresów naprawdę używa sieci.', () => smooth(cachedMetcalfe().map((r) => [r.t, r.aa] as Point), 30)),
  d('terminal_price', 'Terminal Price', 'USD', 'Górna granica, przy której wypadały szczyty cykli.', () => extraSeries('terminal-price')),
  d('balanced_price', 'Balanced Price', 'USD', 'Dolna granica, w okolicy której bywały głębokie dna.', () => balancedPrice(S('realized-price'), extraSeries('terminal-price'))),
  d('realized_loss', 'Realizowana strata, średnia 30 dni', 'mln USD', 'Ile sprzedający tracą dziennie. Skok to kapitulacja.', () => smooth(extraSeries('realized-loss').map(([t, v]) => [t, Math.abs(v) / 1e6] as Point), 30)),
  d('cdd', 'Coin Days Destroyed, średnia 30 dni', 'mln', 'Skok = ruszyły stare monety.', () => scale(smooth(extraSeries('cdd'), 30), 1e-6)),
  d('old_coins', 'Monety nieruszane ponad 10 lat', '% podaży', 'Spadek = ruszyły najstarsze monety.', () => extraSeries('hodl-waves-supply')),
  d('whales_10k', 'Portfele ponad 10 tys. BTC', 'BTC', 'Największe portfele, także giełdy i fundusze.', () => extraSeries('coins-addr-10K-BTC')),
  d('whales_1k', 'Portfele 1–10 tys. BTC', 'BTC', 'Duzi gracze.', () => extraSeries('coins-addr-10K-1K-BTC')),
  d('whales_100', 'Portfele 100–1000 BTC', 'BTC', 'Średni gracze.', () => extraSeries('coins-addr-1K-100-BTC')),
  d('sth_cost', 'Koszt krótkoterminowych', 'USD', 'Średnia cena zakupu monet młodszych niż 155 dni.', () => S('sth-realized-price')),
  d('lth_cost', 'Koszt długoterminowych', 'USD', 'Średnia cena zakupu monet starszych niż 155 dni.', () => S('lth-realized-price')),
  d('true_market_mean', 'True Market Mean', 'USD', 'Średni koszt monet, które naprawdę krążą.', () => S('true-market-mean')),
  ...([['hold', 'Kup i trzymaj'], ['sth', 'Filtr kosztu krótkoterminowych'], ['sma', 'Filtr średniej 100 dni']] as const).map(([k, n]) => d(`trend_${k}`, `Strategia trendu: ${n}`, '×', 'Ile razy urósł wkład w teście na historii. To test reguły, nie Twój wynik.', () => { const c = compareFrom(0); return k === 'hold' ? (c.sth ?? c.sma)?.hold.equity ?? [] : c[k]?.filter.equity ?? []; })),
  d('hashrate', 'Moc sieci', 'EH/s', 'Hashrate Bitcoina.', () => cachedHashrate()?.pts ?? []),
  d('hash_30d', 'Moc sieci, średnia 30 dni', 'EH/s', 'Pod średnią 60 dni = kapitulacja górników.', () => hashRibbons(cachedHashrate()?.pts ?? [])?.fast ?? []),
  d('hash_60d', 'Moc sieci, średnia 60 dni', 'EH/s', 'Druga linia Hash Ribbons.', () => hashRibbons(cachedHashrate()?.pts ?? [])?.slow ?? []),
  d('difficulty', 'Trudność wydobycia', 'T', 'Jeden punkt to jedna korekta, co ok. 2 tygodnie.', () => cachedDifficulty()?.pts ?? []),
  d('hash_vol', 'Zmienność mocy sieci', '%', 'Jak nerwowo zmienia się hashrate.', () => hashVolSeries(cachedHashrate()?.pts ?? [])),
  d('miner_breakeven', 'Próg opłacalności koparek', 'J/TH', 'Im niżej, tym nowszy sprzęt trzeba mieć, żeby zarabiać.', () => breakEvenSeries(C(), cachedHashrate()?.pts ?? [], M('APU000072610'), HALVINGS.map((h) => h.t))),
  d('stablecoins', 'Podaż stablecoinów', 'mld USD', 'Dolary czekające w krypto. Wzrost to paliwo.', () => cachedStables()?.pts ?? []),
  d('stable_dominance', 'Stablecoiny względem BTC', '%', 'Rośnie, gdy rynek ucieka do gotówki.', () => stableDominance(cachedStables()?.pts ?? [], C())),
  d('exchange_balance', 'BTC na giełdach', 'BTC', 'Spadek = monety trafiają do portfeli.', () => cachedExBal()?.pts ?? []),
  d('cvdd', 'CVDD', 'USD', 'Poziom, przy którym historycznie wypadały dna.', () => cachedWooCvdd()?.pts ?? []),
  d('cbbi', 'CBBI', '0-100', 'Zbiorczy wskaźnik szczytu. Blisko 100 = szczyt cyklu.', () => cachedCbbi()?.pts ?? []),
  ...COMPONENTS.map((c) => d(`chain_risk_${c.id.replace(/-/g, '_')}`, `Składnik ryzyka on-chain: ${c.name}`, '', `Ryzyko 0 przy ${c.lo}, ryzyko 1 przy ${c.hi}.`, () => (c.id === 'mvrv' ? ratioSeries(C(), S('realized-price')) : c.id === 'sth-mvrv' ? ratioSeries(C(), S('sth-realized-price')) : S(c.id)))),
  d('etf_flow_day', 'Przepływ ETF dziennie', 'BTC', 'Plus = fundusze kupują, minus = oddają.', () => S('etf-flow-btc')),
  d('etf_flow_5', 'Przepływ ETF z 5 sesji', 'BTC', 'Suma ostatnich pięciu sesji.', () => rolling5(S('etf-flow-btc'))),
  d('etf_flow_week', 'Przepływ ETF tygodniowo', 'BTC', 'Suma tygodnia, mniej szumu niż dzień.', () => weeklySums(S('etf-flow-btc'))),
  d('etf_flow_month', 'Przepływ ETF miesięcznie', 'BTC', 'Suma miesiąca.', () => monthlySums(S('etf-flow-btc'))),
  d('etf_flow_30', 'Przepływ ETF z 30 dni', 'BTC', 'Suma ostatnich 30 dni.', () => rollingDays(S('etf-flow-btc'), 30)),
  d('etf_flow_holiday', 'Przepływ ETF w święta', 'BTC', 'Tylko sesje od 1 grudnia do 10 stycznia.', () => holidayFlows(S('etf-flow-btc'))),
  d('cme_managers', 'Zarządzający aktywami na CME', 'BTC', 'Kontrakty netto według CFTC, raz na tydzień.', () => (cot.cached() ?? []).map((r) => [r.t, r.am] as Point)),
  d('cme_leveraged', 'Fundusze lewarowane na CME', 'BTC', 'Minus to zwykle arbitraż z ETF, a nie gra na spadek.', () => (cot.cached() ?? []).map((r) => [r.t, r.lev] as Point)),
  d('etf_total', 'BTC w funduszach ETF', 'BTC', 'Ile BTC trzymają wszystkie fundusze.', () => S('etf-btc-total')),
  d('cme_basis', 'Baza CME', '% rocznie', 'O ile kontrakt jest droższy od BTC.', () => cachedBasis()?.pts ?? []),
  d('strategy_btc', 'BTC w skarbcu Strategy', 'BTC', 'Stan zapisany przy kolejnych pobraniach.', () => treasuryHistory()),
  // --- altcoiny ---
  d('alt_index', 'Indeks altcoinów', '0-100', 'Od 75 sezon altcoinów, do 25 sezon Bitcoina.', () => cachedAlt()?.series ?? []),
  d('alt_breadth', 'Linia zwyżek i zniżek altów', 'monety', 'Suma dziennych różnic między altami w górę i w dół.', () => cachedAlt()?.adl ?? []),
  // --- makro ---
  d('net_liquidity', 'Płynność netto Fed', 'mld USD', 'Bilans Fed minus konto rządu i reverse repo. Rośnie = łatwiej o pieniądz.', net),
  d('global_liquidity', 'Płynność Fed, EBC i BoJ', 'mld USD', 'Trzy banki centralne razem, w dolarach.', () => globalLiquidity(net(), M('ECBASSETSW'), M('DEXUSEU'), M('JPNASSETS'), M('DEXJPUS'))),
  d('liquidity_risk', 'Ryzyko płynności', '0-1', '0 = luźne pieniądze, 1 = ciasno.', liqRiskHistory),
  d('m2_yoy', 'Podaż pieniądza M2 rok do roku', '%', 'Jak szybko przybywa dolarów.', () => yoy(M('M2SL'))),
  d('dollar', 'Dolar, szeroki indeks', '', 'Silny dolar zwykle ciąży BTC.', () => M('DTWEXBGS')),
  d('dollar_yoy', 'Dolar rok do roku', '%', 'Zwroty tej linii wyprzedzały dołki BTC.', () => yoyDaily(M('DTWEXBGS'))),
  d('dxy', 'Indeks dolara DXY', '', 'Siła dolara wobec głównych walut.', () => (dxyState(cachedEquity('DXY')) ? cachedEquity('DXY') : [])),
  d('foreign_treasuries', 'Obligacje USA w rękach zagranicy', 'bln USD', 'Spadek = zagranica oddaje obligacje.', () => scale(M('WMTSECL1'), 1e-6)),
  d('reverse_repo', 'Reverse repo', 'mld USD', 'Nadwyżka gotówki odłożona w Fed.', () => M('RRPONTSYD')),
  d('bill_gap', 'Bon 1M minus dolna stopa Fed', 'pp', 'Poniżej zera brakuje bezpiecznych bonów.', () => billGap(M('DGS1MO'), M('DFEDTARL'))),
  d('dealers_yoy', 'Aktywa dealerów, zmiana roczna', '%', 'Rosną, gdy rynek bierze dźwignię.', () => yoy(M('BOGZ1FL664090005Q'))),
  ...QT_PERIODS.flatMap((q, i) => [
    d(`qt_btc_${i + 1}`, `BTC w okresie QT: ${q.label}`, '×', 'Ile razy zmieniła się cena od startu zacieśniania.', () => pathFrom(C(), q.start, q.end).map(([x, v]) => [q.start + x * DAY, v] as Point)),
    d(`qt_liquidity_${i + 1}`, `Płynność w okresie QT: ${q.label}`, '×', 'Ta sama skala co BTC w tym okresie.', () => pathFrom(net(), q.start, q.end).map(([x, v]) => [q.start + x * DAY, v] as Point)),
  ]),
  d('fed_rate', 'Stopa Fed', '%', 'Górna granica stopy procentowej.', () => M('DFEDTARU')),
  d('us2y', 'Rentowność USA 2 lata', '%', 'Czego rynek spodziewa się po Fed.', () => M('DGS2')),
  d('us5y', 'Rentowność USA 5 lat', '%', 'Środek krzywej rentowności.', () => M('DGS5')),
  d('us10y', 'Rentowność USA 10 lat', '%', 'Najważniejsza stopa świata.', () => M('DGS10')),
  ...([['gap', '2 lata minus stopa Fed', 'pp', 'Ujemna = rynek czeka na obniżki.'], ['real', 'Realna rentowność 10 lat', '%', 'Po odjęciu inflacji. Wysoka ciąży BTC i złotu.'], ['tp', 'Premia terminowa', 'pp', 'Dopłata za trzymanie długich obligacji.'], ['be', 'Oczekiwana inflacja 10 lat', '%', 'Co rynek zakłada o inflacji.'], ['bill', 'Bon skarbowy 3 miesiące', '%', 'Zysk bez ryzyka.'], ['usdc', 'USDC w Aave', '%', 'Oprocentowanie dolara w krypto.'], ['ai', 'Dług na sztuczną inteligencję', '0-100', 'Jak mocno firmy zadłużają się na AI.']] as const)
    .map(([k, n, u, note]) => d(`rates_${k}`, n, u, note, () => extraPts(k, getData().macro ?? {}))),
  d('usdt_yield', 'USDT w Aave', '%', 'Oprocentowanie drugiego dolara w krypto.', () => cachedStableYield().USDT ?? []),
  d('opportunity', 'BTC nad zyskiem bez ryzyka', '%', 'O ile BTC w rok pobił obligacje.', () => opportunitySeries(C(), M('DGS3MO'))),
  d('sofr_futures', 'Stopy wyceniane przez rynek', '%', 'Data to termin kontraktu, wartość to oczekiwana stopa.', () => (cachedSofr()?.pts ?? []).map((x) => [x.t, x.rate])),
  d('ai_capex', 'Inwestycje pięciu firm technologicznych', 'mld USD', 'Suma roczna, punkt na koniec roku.', () => (cachedBigTech()?.rows ?? []).map((r) => [Date.UTC(Number(r.y.slice(0, 4)), 11, 31), r.capex])),
  d('ai_debt', 'Nowy dług pięciu firm technologicznych', 'mld USD', 'Suma roczna, punkt na koniec roku.', () => (cachedBigTech()?.rows ?? []).map((r) => [Date.UTC(Number(r.y.slice(0, 4)), 11, 31), r.debt])),
  d('hy_spread', 'Spread obligacji śmieciowych', 'pp', 'Rośnie, gdy rynek boi się bankructw.', () => M('BAMLH0A0HYM2')),
  d('ccc_spread', 'Spread najsłabszych firm', 'pp', 'Pierwszy pokazuje kłopoty z kredytem.', () => M('BAMLH0A3HYC')),
  d('curve_10y2y', 'Krzywa 10 lat minus 2 lata', 'pp', 'Poniżej zera = krzywa odwrócona.', () => M('T10Y2Y')),
  d('curve_10y3m', 'Krzywa 10 lat minus 3 miesiące', 'pp', 'Odwrócenie zwykle wyprzedza recesję.', () => M('T10Y3M')),
  d('curve_5y2y', 'Krzywa 5 lat minus 2 lata', 'pp', 'Środek krzywej, zmienia się pierwszy.', () => diff(M('DGS5'), M('DGS2'))),
  d('recession_prob', 'Szansa recesji w 12 miesięcy', '0-1', 'Model Fed z Nowego Jorku. Powyżej 0,3 to ostrzeżenie.', () => recessionProbSeries(M('T10Y3M'))),
  d('curve_now', 'Krzywa rentowności dziś', '%', 'Data to termin wykupu obligacji.', curve(0)),
  d('curve_1y', 'Krzywa rentowności rok temu', '%', 'Te same terminy wykupu co na krzywej dzisiejszej.', curve(365)),
  d('curve_3y', 'Krzywa rentowności trzy lata temu', '%', 'Te same terminy wykupu co na krzywej dzisiejszej.', curve(3 * 365)),
  ...STRESS.map((s) => d(`stress_${s.id.toLowerCase()}`, s.name, s.unit, plainNote(s.note), () => derived(s.id, (id) => getData().macro?.[id]?.pts) ?? M(s.id))),
  d('clock_growth', 'Zegar koniunktury: wzrost', '', 'Powyżej zera gospodarka przyspiesza.', () => trail().map((p) => [p.t, p.growth])),
  d('clock_inflation', 'Zegar koniunktury: inflacja', 'pp', 'Powyżej zera inflacja przyspiesza.', () => trail().map((p) => [p.t, p.infl])),
  d('sahm', 'Reguła Sahm', 'pp', 'Od 0,5 recesja zwykle już trwa.', () => sahmSeries(M('UNRATE'))),
  d('unemployment', 'Bezrobocie w USA', '%', 'Rośnie przed recesją i w jej trakcie.', () => M('UNRATE')),
  d('jobless_claims', 'Wnioski o zasiłek w USA', 'osoby', 'Tygodniowy, najszybszy sygnał z rynku pracy.', () => M('ICSA')),
  d('cpi_yoy', 'Inflacja CPI rok do roku', '%', 'Cel Fed to 2%.', () => yoy(M('CPIAUCSL'))),
  d('policy_stance', 'Polityka Fed: jastrząb czy gołąb', '0-100', '0 = jastrząb (drogi pieniądz), 100 = gołąb (tani pieniądz).', () => stanceHistory((id) => getData().macro?.[id]?.pts, pubDates())),
  // --- agregat światowy ---
  d('aggregate', 'Agregat rynku światowego', '0-1', '0 = kryzys, 1 = dodruk i pompowanie.', () => history().line),
  ...WORLD.map((w) => d(`pillar_${w.id}`, `Filar agregatu: ${w.name}`, '0-1', plainNote(w.note), () => history().parts[w.id] ?? [])),
  // --- rynki ---
  ...([['NASDAQCOM', 'nasdaq', 'Nasdaq', 'log'], ['SP500', 'sp500', 'S&P 500', 'log'], ['DTWEXBGS', 'dollar', 'dolarem', 'log'], ['DGS10', 'us10y', 'rentownością 10 lat', 'diff']] as const)
    .flatMap(([m, id, n, mode]) => [30, 90, 180].map((w) => d(`corr_${id}_${w}`, `Korelacja BTC z: ${n}, ${w} sesji`, '-1 do 1', '1 = ruszają się razem, -1 = odwrotnie, 0 = bez związku.', () => rollingCorrelation(C(), M(m), w, mode)))),
  d('beta_asymmetry', 'Asymetria BTC względem Nasdaq', '×', 'Powyżej 1 BTC mocniej spada z Nasdaq, niż z nim rośnie.', () => rollingBetaAsymmetry(C(), M('NASDAQCOM'), 120)),
  d('vix', 'VIX', 'pkt', 'Nerwowość rynku akcji USA.', () => M('VIXCLS')),
  d('banks_sp500', 'Banki USA do S&P 500', '×', 'Spadek = rynek boi się o banki.', () => ratioSeries(cachedEquity('BKX'), cachedEquity('SPY'))),
  d('nasdaq', 'Nasdaq', 'pkt', 'Akcje technologiczne.', () => M('NASDAQCOM')),
  d('sp500', 'S&P 500', 'pkt', 'Szeroki rynek akcji w USA.', () => M('SP500')),
  d('gold', 'Złoto', 'USD', 'Cena uncji (PAXG).', goldD),
  d('soxx', 'Producenci chipów (SOXX)', 'USD', 'Lider cyklu sztucznej inteligencji.', () => cachedEquity('SOXX')),
  d('sp500_200w', 'S&P 500 nad średnią 200 tygodni', '%', 'Blisko zera zwykle kończyły się bessy.', () => dist200w(M('SP500'))),
  d('btc_gold', 'BTC w złocie', 'uncje', 'Ile uncji złota kosztuje jeden BTC.', () => ratioSeries(C(), goldD(), 2)),
  d('nasdaq_gold', 'Nasdaq w złocie', 'uncje', 'Akcje mierzone złotem.', () => ratioSeries(M('NASDAQCOM'), goldD(), 3)),
  d('sp500_gold', 'S&P 500 w złocie', 'uncje', 'Akcje mierzone złotem.', () => ratioSeries(M('SP500'), goldD(), 3)),
  d('btc_sp500', 'BTC w S&P 500', '×', 'Rośnie, gdy BTC bije akcje.', () => ratioSeries(C(), M('SP500'), 4)),
  d('btc_nasdaq', 'BTC w Nasdaq', '×', 'Rośnie, gdy BTC bije akcje technologiczne.', () => ratioSeries(C(), M('NASDAQCOM'), 4)),
  d('btc_dow', 'BTC w Dow Jones', '×', 'Rośnie, gdy BTC bije starą gospodarkę.', () => ratioSeries(C(), M('DJIA'), 4)),
  d('gold_sp500', 'Złoto w S&P 500', '×', 'Rośnie, gdy złoto bije akcje.', () => ratioSeries(goldD(), M('SP500'), 4)),
  d('btc_real', 'BTC po inflacji', 'USD', 'Cena w dzisiejszych dolarach.', () => deflate(C(), M('CPIAUCSL'))),
  d('nasdaq_real', 'Nasdaq po inflacji', 'pkt', 'W dzisiejszych dolarach.', () => deflate(M('NASDAQCOM'), M('CPIAUCSL'))),
  d('sp500_real', 'S&P 500 po inflacji', 'pkt', 'W dzisiejszych dolarach.', () => deflate(M('SP500'), M('CPIAUCSL'))),
  d('gold_real', 'Złoto po inflacji', 'USD', 'W dzisiejszych dolarach.', () => deflate(goldD(), M('CPIAUCSL'))),
  d('dollar_power', 'Siła nabywcza dolara', '', 'Start serii = 100. Spada razem z inflacją.', () => dollarPower(M('CPIAUCSL'))),
  ...COMMODITIES.filter((c) => c.id !== 'GOLD').map((c) => d(`commodity_${c.id.toLowerCase()}`, c.name, c.unit, `${c.note}.`, () => commodity(c.id))),
  ...COMMODITIES.map((c) => d(`commodity_risk_${c.id.toLowerCase()}`, `Ryzyko: ${c.name}`, '0-1', 'Cena miesięczna na tle średniej z 4 lat. 0 = tanio, 1 = drogo.', () => assetRisk(commodity(c.id), 48))),
  d('copper_gold', 'Miedź do złota', '', 'Rośnie, gdy rynek wierzy we wzrost gospodarczy.', () => ratioMonthly(commodity('PCOPPUSDM'), monthly(goldW()))),
  d('oil_gold', 'Ropa do złota', '', 'Wysoko = presja inflacyjna z energii.', () => ratioMonthly(commodity('DCOILWTICO'), monthly(goldW()))),
  d('btc_gold_monthly', 'BTC do złota, miesięcznie', 'uncje', 'BTC kontra stary bezpieczny pieniądz.', () => ratioMonthly(monthly(C()), monthly(goldW()))),
  d('btc_energy', 'BTC do spółek energetycznych', '×', 'Spadek = pieniądze idą z ryzyka do energii.', () => ratioMonthly(monthly(C()), monthly(cachedEquity('XLE')))),
  d('us10y_fair', 'Rentowność 10 lat z modelu miedź do złota', '%', 'Porównaj z prawdziwą rentownością 10 lat.', () => fairYieldFromRatio(ratioMonthly(commodity('PCOPPUSDM'), monthly(goldW())), monthly(M('DGS10'))).fair),
  d('gold_fair', 'Złoto z modelu', 'USD', 'Ile złoto powinno kosztować przy tym dolarze i tej realnej stopie.', () => goldFair(monthly(goldW()), monthly(M('DTWEXBGS')), monthly(M('DFII10')))?.fair ?? []),
  // --- cykle ---
  ...ANCH.flatMap(([a, n]) => [
    ...BACK.map((b, i) => d(`cycle_${a}_${i}`, `Cykl BTC ${n}: ${b}`, '×', 'Ile razy cena jest wyżej niż w punkcie startu cyklu.', cycleAt(a, i))),
    d(`cycle_${a}_mean`, `Średnia zamkniętych cykli ${n}`, '×', 'Nałożona na daty bieżącego cyklu, także do przodu.', cycleMean(a, 'mean')),
    d(`cycle_${a}_lo`, `Dolny pas cykli ${n}`, '×', 'Typowy rozrzut poprzednich cykli.', cycleMean(a, 'lo')),
    d(`cycle_${a}_hi`, `Górny pas cykli ${n}`, '×', 'Typowy rozrzut poprzednich cykli.', cycleMean(a, 'hi')),
  ]),
  ...YEARS.flatMap(([a, n]) => [
    ...[0, 1, 2, 3, 4].map((b) => d(`year_${a}_${b}`, `${n}: ${b ? `rok ${b} wstecz` : 'ten rok'}`, '%', 'Zmiana od 1 stycznia.', yearAt(a, b))),
    d(`year_${a}_mean`, `${n}: średnia 4 zamkniętych lat`, '%', 'Nałożona na daty bieżącego roku.', yearMean(a)),
  ]),
  ...[0, 1, 2, 3].map((i) => d(`fed_cycle_${i}`, `BTC po zwrocie Fed: ${BACK[i]}`, '×', 'Od 90 dni przed pierwszym ruchem stóp do 720 dni po nim.', () => { const t = fedTurns(M('DFEDTARU')), x = t[t.length - 1 - i]; return x ? trajectory(C(), x.t, 90, 720).map(([k, v]) => [x.t + k * DAY, v] as Point) : []; })),
  d('fed_hike_median', 'BTC po podwyżkach stóp: mediana', '×', 'Mediana 90 dni po każdej podwyżce; daty liczone od ostatniej podwyżki.', () => { const h = allHikes(), l = h[h.length - 1]; return l ? medianPath(h.map((x) => x.pts)).map(([k, v]) => [l.t + k * DAY, v] as Point) : []; }),
  ...([['btc', 'BTC', C], ['nasdaq', 'Nasdaq', () => M('NASDAQCOM')], ['sp500', 'S&P 500', () => M('SP500')], ['gold', 'Złoto', goldW], ['m2', 'Podaż pieniądza M2', () => M('M2SL')]] as Array<[string, string, () => Point[]]>)
    .map(([id, n, f]) => d(`cagr4_${id}`, `Zwrot 4-letni: ${n}`, '% rocznie', 'Średni roczny zysk z kupna cztery lata wcześniej.', () => rollingCagr(f(), 4, id === 'm2' ? 30 : 7))),
  ...BACK.map((b, i) => d(`drawdown_${i}`, `Obsunięcie od szczytu cyklu: ${b}`, '%', 'Ile cena straciła od szczytu, przez 600 dni.', () => { const c = detectCycles(C()).filter((x) => x.top), x = c[c.length - 1 - i]; return x ? drawdownPath(C(), x.top!.t, x.top!.p, 600).map(([k, v]) => [x.top!.t + k * DAY, v] as Point) : []; })),
  d('analog_now', 'Ostatnie pół roku BTC', '%', 'Zmiana względem dzisiejszej ceny.', () => { const r = analogsNow(); return r ? r.path.map(([k, v]) => [r.now + k * DAY, v] as Point) : []; }),
  ...[0, 1, 2].map((i) => d(`analog_${i + 1}`, `Podobny okres z historii nr ${i + 1}`, '%', 'Zmiana względem podobnego dnia. Daty są z tamtego okresu, widać też rok po nim.', () => { const a = analogsNow()?.list[i]; return a ? a.path.map(([k, v]) => [a.t + k * DAY, v] as Point) : []; })),
  d('midterm_months', 'BTC w miesiącach lat midterm', '%', 'Zmiana w każdym miesiącu lat wyborów połówkowych.', () => Object.entries(midtermMonths(C())).flatMap(([y, v]) => v.flatMap((x, m) => (x == null ? [] : [[Date.UTC(Number(y), m, 1), x] as Point])))),
  d('xmas_btc', 'BTC wokół Świąt w latach midterm', '×', '25 grudnia = 1. Od 60 dni przed do 180 dni po.', xmas(C)),
  ...HOLIDAY_ALTS.map((s) => d(`xmas_${s.toLowerCase()}`, `${s} wokół Świąt w latach midterm`, '×', '25 grudnia = 1. Pojawia się po wybraniu tej monety w aplikacji.', xmas(() => altDaily(s)))),
  ...WAVES.map((w) => d(`wave_${w.id}`, `Fala: ${w.name}`, '%', `Okres ${w.period}. 100 = szczyt fali, -100 = dołek. To model, nie prognoza.`, waveMonthly(w.id))),
  d('compass_tide', 'Ślad Kompasu: przypływ', '0-1', 'Ryzyko płynności na koniec miesiąca. Nisko = sprzyja.', () => trailPoints().map((p) => [p.t, p.liq])),
  d('compass_boat', 'Ślad Kompasu: łódka', '0-1', 'Ryzyko łączne na koniec miesiąca. Nisko = tanio.', () => trailPoints().map((p) => [p.t, p.sum])),
  // --- raporty ---
  d('bot_decisions', 'Decyzje bota na wykresie', '', 'Wartość to numer rodzaju decyzji z migawki. Bez kwot.', () => (cachedBot()?.decisions ?? []).map((x) => [dayT(x.data), BOT_TYPES.findIndex((t) => t.typ === x.typ) + 1] as Point).filter((x) => x[1] > 0)),
  d('cowen_mood_weeks', 'Nastrój Cowena: tygodnie', '-100 do 100', '-100 = bessa, 100 = hossa. Z jego odcinków, nowsze ważą więcej.', () => moodSeries('tygodnie')),
  d('cowen_mood_cycle', 'Nastrój Cowena: cały cykl', '-100 do 100', '-100 = bessa, 100 = hossa. Z jego odcinków, nowsze ważą więcej.', () => moodSeries('cykl')),
];

function trail(): ReturnType<typeof clockTrail> { return clockTrail(M('UNRATE'), M('ICSA'), M('CPIAUCSL'), 60, Date.now(), M('INDPRO')); }
function grid(mode: 'avg' | 'ret'): Point[] {
  return monthGrid(mode === 'avg' ? risk() : C(), mode).flatMap((r) => r.cells.flatMap((v, m) => (v == null ? [] : [[Date.UTC(r.year, m, 1), v] as Point]))).sort((a, b) => a[0] - b[0]);
}
function plainNote(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.'); }
