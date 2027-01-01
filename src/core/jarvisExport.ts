/**
 * Migawka dla JARVISA: krótkie odczyty z całej aplikacji oprócz Kuli Śnieżnej i pieniędzy Saz.
 * Pozycje powstają tylko z jawnej listy ITEMS. Test zna jej dokładną treść, więc nowe id wymaga świadomej zgody.
 *
 * Nie importuj modułów portfela, widgetSnapshot ani aiExport: zawierają prywatne kwoty. Nie czytaj kluczy
 * wymienionych w PRIVATE_KEYS (test podstawia tam fałszywe kwoty i szuka ich w wyniku).
 */
import { bottomWatch, liquidityRisk, midtermMonths, tideBoat, topWatch } from '../math/compass';
import { clockTrail, PHASES, sahmSeries } from '../math/businessCycle';
import { assetRisk, COMMODITIES, monthly } from '../math/commodities';
import { cycleClock, forwardReturnByBand, timeInBands } from '../math/cycleClock';
import { capitulationIndex, deathCrosses, metcalfeFit, premium200w, rollingCagr } from '../math/cycleMetrics';
import { bennerPosition, detectCycles, monthStats, presidentialPosition } from '../math/cycleStats';
import { GROUPS, inGroup, phase, realEstatePhase, yearNow } from '../math/cycleWaves';
import { dcaBand } from '../math/dcaPlan';
import { hashRibbons } from '../math/hashRibbons';
import { priceAtRisk } from '../math/cowenRisk';
import { globalLiquidity, netLiquidity } from '../math/liquidity';
import { stressRows } from '../math/macroStress';
import { stanceAt, stanceZone } from '../math/policyStance';
import { powerLawFair } from '../math/powerLaw';
import { regimeOf } from '../math/quantileFan';
import { pulseZone } from '../math/marketAggregate';
import { backtestRiskDca, midtermAccumulator } from '../math/riskTools';
import { zoneName } from '../math/riskZones';
import { ethStats } from '../math/signals2112';
import { monthlySums } from '../math/signals2212';
import { stableDominance, stableDomSignal } from '../math/stablecoins';
import { changeOver, pctOver, ratioSeries, rollingCorrelation, yoy, type Point } from '../math/stats';
import { bondSentence, recessionProbNow } from '../math/yieldCurve';
import { worldNow, WORLD } from '../math/worldPulse';
import { calcObservationLevels } from '../math/observationLevels';
import { assetTurn } from '../math/businessCycle';
import { altSeasonLabel } from '../math/altseason';
import { change, monthRange } from '../math/monthly';
import { regDays, regsSoon } from '../data/cryptoRegs';
import { cachedAlt } from './altData';
import { chainRiskNow } from './chainRisk';
import { BOT_TYPES, cachedBot, dayT } from './botData';
import { cachedCbbi, cachedExBal, cachedHashrate, cachedStables, cachedWooCvdd } from './chainExtra';
import { cachedBasis } from './cmeBasis';
import { cachedDvol, cachedOptions } from './deribit';
import { cachedEquity } from './equityData';
import { globalSeries } from './globalHistory';
import { cachedInterest, interestScore } from './interestData';
import { cachedMetcalfe } from './metcalfeData';
import { cachedPair } from './pairData';
import { realizedHistory } from './realized';
import { activeRisk } from './riskSelect';
import { getData } from './store';
import { cachedStableYield } from './stableYield';
import { cachedStreet } from './streetData';
import { cachedGovernments, cachedTreasury } from './treasuryData';
import { iso, MAX_BYTES, MAX_ITEMS, packSeries, plain, type JvItem, type JvSeries, type JvSnapshot } from './jarvisFormat';
import { labLines, SERIES } from './jarvisSeries';
import { liqInput, watchInput } from '../features/compass/compassView';
import { analogLine } from '../features/cycles/analogView';
import { CYCLES } from '../features/cycles/longCycles';
import { clocks } from '../features/cycles/whereView';
import { cachedOdds } from './cowenOdds';
import { expertScenarioRows } from '../features/brief/briefView';
import { linksLine } from '../features/macro/linksNow';
import { pubDates, upcoming } from '../features/macro/events';
import { mriNow } from '../features/risk/mriNow';
import { regimeNow } from '../features/risk/regimeNow';
import { summaryNow } from '../features/risk/summaryNow';
import { compareFrom } from '../features/risk/trendView';
import { crowdInputs, dailyCapitulations } from '../features/sentiment/crowdSignals';
import { cachedFng } from '../features/sentiment/fngView';
import { cached as cachedLev, levScore } from '../features/sentiment/leverageView';
import { currentMorning } from '../features/start/morningView';
import { memoLines } from '../features/start/memoView';
import { history } from '../features/start/aggregateView';
import { analyzeCycle } from '../math/loukas';
import { getMarkers } from '../ui/chart/chartBridge';
import { fx, sgn } from '../features/ui';

const DAY = 86_400_000;
/** Klucze pamięci, których ten moduł nigdy nie czyta. */
export const PRIVATE_KEYS = ['cm_hold', 'cm_ledger_v1', 'cm_goal', 'cm_goals', 'cm_lgoals_v1', 'cm_base', 'cm_sb', 'cm_sp', 'cm_profile', 'cm_profile_v1', 'cm_strat_meta', 'cm_strat_prev', 'cm_backup_prev', 'cm_notes', 'cm_cashflow_v1', 'cm_bitbo_key', 'cm_fred_key', 'cm_gemini_key', 'cm_bot_token'];

/** Wynik jednej pozycji: wartość i czas jej danych. `null` = brak danych, więc pozycji nie ma. */
type Out = { v: string | number; at?: number; unit?: string } | null;
export interface ItemDef { id: string; name: string; unit: string; note: string; get: (now: number) => Out }

const M = (id: string): Point[] => getData().macro?.[id]?.pts ?? [];
const S = (id: string): Point[] => getData().onchain?.series[id] ?? [];
const C = (): Point[] => getData().closes;
const px = (): number | null => getData().price ?? C().at(-1)?.[1] ?? null;
const lastT = (...p: Array<Point[] | undefined>): number | undefined => { const t = p.map((x) => x?.at(-1)?.[0]).filter((x): x is number => x != null); return t.length ? Math.min(...t) : undefined; };
/** Czas ceny: na żywo to teraz, inaczej ostatnia świeca. */
const priceT = (now: number): number | undefined => (getData().live ? now : lastT(C()));
const usd = (v: number): string => `${Math.round(v).toLocaleString('pl-PL').replace(/\s/g, ' ')} USD`;
const date = (t: number): string => new Date(t).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const when = (t: number): string => new Date(t).toLocaleString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const lastOf = (p: Point[], dec: number, k = 1): Out => { const l = p.at(-1); return l && Number.isFinite(l[1]) ? { v: fx(l[1] * k, dec), at: l[0] } : null; };
const ar = () => { const D = getData(); return D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null; };
const net = (): Point[] => netLiquidity(M('WALCL'), M('WTREGEN'), M('RRPONTSYD'));
const goldP = (): Point[] => (cachedPair('XAU/USD', '1d')?.rows ?? []).map((k) => [k[0], k[4]] as Point);
const weeklyPts = (now: number): Point[] => { const D = getData(), p = px(); const w = D.weekly.filter((k) => k[0] + 7 * DAY <= now).map((k) => [k[0], k[4]] as Point); if (p != null) w.push([now, p]); return w; };
const list = (a: Array<string | null | undefined>): string => a.filter(Boolean).join('; ');
const cut = (s: string, n = 1500): string => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const okItems = (w: ReturnType<typeof bottomWatch>): string => `${w.met} z ${w.known} warunków spełnionych${w.met ? `: ${w.items.filter((x) => x.ok).map((x) => x.label).join(', ')}` : ''}`;
const smaTxt = (p: Point[], n: number, price: number): string | null => { if (p.length < n) return null; const v = p.slice(-n).reduce((a, x) => a + x[1], 0) / n; return `${usd(v)} (cena ${sgn((price / v - 1) * 100, 0, '%')})`; };

const i = (id: string, name: string, unit: string, note: string, get: ItemDef['get']): ItemDef => ({ id, name, unit, note, get });

export const ITEMS: ItemDef[] = [
  // --- rynek ---
  i('btc_price', 'Cena BTC', 'USD', 'Bieżąca cena Bitcoina.', (n) => { const p = px(); return p == null ? null : { v: Math.round(p), at: priceT(n) }; }),
  i('btc_changes', 'Zmiana ceny BTC', '', 'Zmiana w kilku okresach.', (n) => { const c = C(); return c.length < 40 ? null : { v: list([7, 30, 90, 365].map((d) => { const v = pctOver(c, d); return v == null ? null : `${d} dni ${sgn(v, 1, '%')}`; })), at: priceT(n) }; }),
  i('btc_from_ath', 'BTC od rekordu', '%', 'O ile cena jest niżej od najwyższego zamknięcia w historii.', (n) => { const p = px(), c = C(); return p == null || !c.length ? null : { v: sgn((p / Math.max(p, ...c.map((x) => x[1])) - 1) * 100, 1), at: priceT(n) }; }),
  i('btc_averages', 'BTC a średnie', '', 'Średnia 20 tygodni to granica hossy, 200 tygodni to historyczna podłoga.', (n) => {
    const p = px(), w = weeklyPts(n), c = C();
    if (p == null || w.length < 21) return null;
    return { v: list([[20, 'tygodni', w], [50, 'tygodni', w], [200, 'tygodni', w], [200, 'dni', c]].map(([k, u, s]) => { const t = smaTxt(s as Point[], k as number, p); return t && `${k} ${u}: ${t}`; })), at: priceT(n) };
  }),
  i('btc_dominance', 'Dominacja BTC', '%', 'Udział Bitcoina w całym rynku krypto.', (n) => { const h = globalSeries('BTC.D').at(-1); if (h) return { v: fx(h[4], 1), at: h[0] }; const d = getData().ext?.dom; return d == null ? null : { v: fx(d, 1), at: n }; }),
  i('crypto_cap', 'Kapitalizacja rynku krypto', 'bln USD', 'Wartość wszystkich kryptowalut razem.', () => { const h = globalSeries('TOTAL').at(-1); return h ? { v: fx(h[4] / (h[4] > 1e9 ? 1e12 : 1000), 2), at: h[0] } : null; }),
  i('observation_levels', 'Poziomy do obserwacji', '', 'Ceny, przy których rynek często reaguje.', (n) => {
    const p = px(), r = realizedHistory().at(-1);
    if (p == null || !C().length) return null;
    const l = calcObservationLevels({ closes: C(), currentPrice: p, realizedPrice: r?.[1] ?? S('realized-price').at(-1)?.[1] ?? null, realizedDate: r ? date(r[0]) : null, timestamp: n });
    return l.length ? { v: cut(list(l.map((x) => `${x.name}: ${usd(x.price)}${x.priceHigh == null ? '' : `–${usd(x.priceHigh)}`}`))), at: priceT(n) } : null;
  }),
  i('network_value', 'Wartość sieci według Metcalfe’a', 'USD', 'Ile BTC byłby wart według liczby aktywnych adresów.', () => { const f = metcalfeFit(cachedMetcalfe()); return f ? { v: `${usd(f.fair)}, pasmo ${usd(f.low)}–${usd(f.high)}`, at: f.at, unit: '' } : null; }),
  // --- ryzyko ---
  i('risk_price', 'Ryzyko ceny BTC', '0-1', '0 = historycznie tanio, 1 = historycznie drogo.', (n) => { const r = ar(); return r ? { v: fx(r.last, 2), at: priceT(n) } : null; }),
  i('risk_zone', 'Strefa ryzyka', '', 'Nazwa strefy, w której jest ryzyko ceny.', (n) => { const r = ar(); return r ? { v: zoneName(r.last), at: priceT(n) } : null; }),
  i('risk_change', 'Zmiana ryzyka', '', 'Czy rynek robi się droższy, czy tańszy na tle historii.', (n) => { const r = ar(); if (!r) return null; const f = (d: number) => { const v = changeOver(r.series, d); return v == null ? null : `${d} dni ${sgn(v, 2)}`; }; return { v: list([f(7), f(30), f(365)]), at: priceT(n) }; }),
  i('risk_summary', 'Ryzyko łączne', '0-1', 'Cena, on-chain i nastroje razem.', (n) => { const s = summaryNow(n); return s.total == null ? null : { v: `${fx(s.total, 2)} (${zoneName(s.total)})`, at: priceT(n) }; }),
  i('risk_onchain', 'Ryzyko on-chain', '0-1', 'Średnia pięciu wskaźników z sieci. Poniżej 0,10 to strefa dna.', () => { const r = chainRiskNow(); return r?.total == null ? null : { v: fx(r.total, 2), at: lastT(r.series) ?? lastT(S('nupl')) }; }),
  i('risk_levels', 'Cena BTC przy poziomach ryzyka', '', 'Ile kosztowałby BTC przy danym ryzyku według modelu Cowena.', (n) => { const r = ar(); return r?.cowen ? { v: list([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((x) => `${fx(x, 1)}: ${usd(priceAtRisk(x, r.cowen!))}`)), at: priceT(n) } : null; }),
  i('risk_regime', 'Reżim ryzyka', '', 'Niski, średni albo wysoki, z ceny, luki do średniego kosztu i zmienności.', () => { const r = regimeNow(); return r ? { v: `${r.level} (${fx(r.now, 2)})`, at: lastT(r.series) } : null; }),
  i('mean_reversion', 'Mean Reversion Index', '0-1', 'Jak daleko cena odjechała od swoich kotwic. Decyl 1 = najniżej w historii.', () => { const r = mriNow(); return r ? { v: `${fx(r.last, 2)}, decyl ${r.decile} z 10`, at: lastT(r.series) } : null; }),
  i('power_law', 'BTC a trend Power Law', '', 'Długoterminowy trend ceny.', (n) => { const p = px(); if (p == null) return null; const f = powerLawFair(n); return { v: `trend ${usd(f)}, cena ${sgn((p / f - 1) * 100, 0, '%')}`, at: priceT(n) }; }),
  i('quantile_zone', 'Pasmo kwantylowe', '', 'Gdzie cena jest na tle wszystkich poprzednich lat.', (n) => { const p = px(); return p == null ? null : { v: regimeOf(p, n), at: priceT(n) }; }),
  i('premium_200w', 'Premia nad średnią 200 tygodni', '%', 'Im niżej, tym bliżej historycznej podłogi.', (n) => { const r = premium200w(weeklyPts(n)); return r.now == null ? null : { v: `${sgn(r.now, 0)}${r.shareAbove == null ? '' : `, wyżej było przez ${fx(r.shareAbove * 100, 0)}% historii`}`, at: priceT(n) }; }),
  i('risk_time_in_bands', 'Czas w pasmach ryzyka', '% czasu', 'Jaką część historii BTC spędził w każdym paśmie ryzyka.', () => { const r = ar(); if (!r) return null; return { v: list(timeInBands(r.series).map((x, k) => `${fx(k / 10, 1)}–${fx((k + 1) / 10, 1)}: ${fx(x, 0)}%`)), at: lastT(r.series) }; }),
  i('risk_forward', 'Co było rok później', '', 'Mediana zmiany BTC po roku od każdego pasma ryzyka. To historia, nie prognoza.', () => { const r = ar(); if (!r) return null; const v = list(forwardReturnByBand(r.series, C()).map((b, k) => (b.median == null || b.n < 30 ? null : `ryzyko ${fx(k / 10, 1)}–${fx((k + 1) / 10, 1)}: ${sgn(b.median, 0, '%')}`))); return v ? { v, at: lastT(C()) } : null; }),
  // --- DCA bez kwot ---
  i('dca_multiplier', 'Dynamic DCA dziś', '', 'Sam mnożnik z ryzyka ceny. Kwoty są tylko w Kuli Śnieżnej.', (n) => { const r = getData().risk; if (r == null) return null; const b = dcaBand(r); return { v: b > 0 ? `KUP ${b}x` : b < 0 ? `SPRZEDAJ ${-b}y` : 'TRZYMAJ', at: priceT(n) }; }),
  i('dca_weighted_test', 'DCA ważone ryzykiem na historii', '%', 'O ile średnia cena zakupu od 2018 r. była niższa niż w zwykłym DCA. Test reguły, nie Twój wynik.', () => { const r = ar(); if (!r) return null; const b = backtestRiskDca(r.series, C(), Date.UTC(2018, 0, 1), 100); return b && b.weighted.btc > 0 && b.flat.btc > 0 ? { v: fx((b.flat.avg / b.weighted.avg - 1) * 100, 1), at: lastT(C()) } : null; }),
  // --- Kompas i cykl ---
  i('compass_verdict', 'Werdykt Kompasu', '', 'Przypływ to pieniądz na świecie, łódka to wycena BTC.', (n) => { const t = tideBoat(liquidityRisk(liqInput(), n).total, summaryNow(n).total); return t ? { v: plain(`${t.title}. ${t.text}`), at: lastT(M('DTWEXBGS'), C()) } : null; }),
  i('risk_liquidity', 'Ryzyko płynności', '0-1', '0 = łatwo o pieniądz, 1 = ciasno.', (n) => { const r = liquidityRisk(liqInput(), n); return r.total == null ? null : { v: `${fx(r.total, 2)}; ${list(r.parts.filter((x) => x.risk != null).map((x) => `${x.name} ${fx(x.risk!, 2)}`))}`, at: lastT(M('DTWEXBGS'), M('WALCL')) }; }),
  i('bottom_watch', 'Lista warunków dna', '', 'Im więcej spełnionych, tym bardziej wygląda to na dno.', (n) => { const w = bottomWatch(watchInput()); return w.known ? { v: okItems(w), at: priceT(n) } : null; }),
  i('top_watch', 'Lista warunków szczytu', '', 'Im więcej spełnionych, tym bardziej wygląda to na szczyt.', (n) => { const w = topWatch(watchInput()); return w.known ? { v: okItems(w), at: priceT(n) } : null; }),
  i('cycle_phase', 'Faza cyklu', '', 'Gdzie jesteśmy na tle dołków z poprzednich cykli.', (n) => { const c = cycleClock(C(), n); return c.state === 'brak danych' ? null : { v: `${c.state}${c.daysSinceTop == null ? '' : `, dzień ${c.daysSinceTop} od szczytu`}${c.window ? `, poprzednie dołki wypadały w dniach ${c.window[0]}–${c.window[1]}` : ''}`, at: priceT(n) }; }),
  i('cycle_drawdown', 'Spadek od szczytu cyklu', '%', 'Ile cena straciła od szczytu tego cyklu i ile w poprzednich.', (n) => { const c = cycleClock(C(), n); return c.drawdownNow == null ? null : { v: `${sgn(c.drawdownNow, 0)}; wcześniej ${list(c.past.map((x) => (x.drawdown == null ? null : `${x.label}: ${sgn(x.drawdown, 0, '%')}`)))}`, at: priceT(n) }; }),
  i('cycle_clocks', 'Zegary cykli', '', 'Halving, szczyt, cykl prezydencki i Fed.', (n) => { const c = clocks(n); return C().length && c.length ? { v: cut(list(c.map((x) => `${x.title}: ${x.value}`))), at: priceT(n) } : null; }),
  i('cycle_dates', 'Szczyty i dna cykli', '', 'Zamknięcia dnia w punktach zwrotnych.', () => { const c = detectCycles(C()); return c.length ? { v: list(c.map((x) => `cykl ${x.label}: ${x.top ? `szczyt ${date(x.top.t)} ${usd(x.top.p)}` : 'bez szczytu'}${x.bottomAfter ? `, ${x.complete ? 'dno' : 'najniżej dotąd'} ${date(x.bottomAfter.t)} ${usd(x.bottomAfter.p)}` : ''}`)), at: lastT(C()) } : null; }),
  i('cycle_return', 'Zwrot z ostatnich 4 lat', '% rocznie', 'Średni roczny zysk z kupna BTC cztery lata temu.', () => lastOf(rollingCagr(C(), 4), 1)),
  i('analog', 'Dziś przypomina', '', 'Najbardziej podobny okres z historii BTC.', () => { const a = analogLine(); return a ? { v: a, at: lastT(C()) } : null; }),
  i('loukas_cycles', 'Rytm cykli Loukasa', '', 'Cykle od dołka do dołka: dzienny 45–75 dni, tygodniowy 20–32 tygodnie.', () => {
    const c = C(); if (c.length < 1200) return null;
    const lt = c[c.length - 1][0], st = lt - 3 * 365 * DAY, low = detectCycles(c).filter((x) => x.bottomAfter && x.complete).at(-1)?.bottomAfter;
    const from = low && low.t < lt - 400 * DAY ? low.t : st, d = analyzeCycle(c, from, 45, 75), w = analyzeCycle(c, from, 140, 224);
    return d || w ? { v: list([d && `dzienny: dzień ${d.daysSinceLow} od dołka, zwykle trwa ${Math.round(d.avgLen)} dni`, w && `tygodniowy: ${Math.round(w.daysSinceLow / 7)} tygodni od dołka, zwykle trwa ${Math.round(w.avgLen / 7)}`]), at: lt } : null;
  }),
  i('presidential_cycle', 'Cykl prezydencki USA', '', 'Rok 2 to wybory połówkowe, zwykle najsłabszy.', (n) => { const p = presidentialPosition(n); return { v: `rok ${p.year} z 4, następne wybory ${date(p.nextElection)}`, at: n }; }),
  i('midterm_months', 'Ten miesiąc w latach midterm', '', 'Zmiana BTC w tym miesiącu lat wyborów połówkowych.', (n) => { const m = new Date(n).getUTCMonth(), r = Object.entries(midtermMonths(C())).filter(([, v]) => v[m] != null); return r.length ? { v: list(r.map(([y, v]) => `${y}: ${sgn(v[m]!, 0, '%')}`)), at: lastT(C()) } : null; }),
  i('midterm_buying', 'Zakupy pod koniec roku midterm', '', 'Wynik kupowania od października do grudnia w latach wyborów połówkowych.', () => { const r = midtermAccumulator(C()); return r.length ? { v: list(r.map((x) => `${x.year}: ${x.r1 == null ? `na razie ${sgn(x.now, 0, '%')}` : `po roku ${sgn(x.r1, 0, '%')}`}${x.r2 == null ? '' : `, po dwóch ${sgn(x.r2, 0, '%')}`}`)), at: lastT(C()) } : null; }),
  i('season', 'Sezonowość miesiąca', '', 'Jak BTC zachowywał się w tym miesiącu w poprzednich latach.', (n) => { const s = monthStats(C(), new Date(n).getUTCMonth()); return s ? { v: `mediana ${sgn(s.median, 1, '%')}, średnia ${sgn(s.avg, 1, '%')}, na plusie ${fx(s.up, 0)}% z ${s.n} lat`, at: lastT(C()) } : null; }),
  i('cycle_waves', 'Fale cykli', '', 'Kierunek każdej fali i jej następny punkt zwrotny. To model, nie prognoza.', (n) => { const y = yearNow(n); return { v: cut(list(GROUPS.flatMap(([g]) => inGroup(g)).map((w) => { const p = phase(w, y); return `${w.name}: ${p.dir > 0 ? 'rośnie' : 'opada'}${p.next ? ` do ok. ${Math.floor(p.next[0])}` : ''}`; })), 2500), at: n }; }),
  i('long_cycles', 'Długie cykle', '', 'Co mówią cykle cywilizacyjne o ryzyku. Dowody bywają słabe.', (n) => ({ v: cut(list(CYCLES.map((c) => `${c.name}: ${plain(c.phase().text)}`)), 3000), at: n })),
  i('real_estate_cycle', 'Cykl nieruchomości', '', 'Około 18 lat od dołka do dołka.', (n) => { const r = realEstatePhase(yearNow(n)); return { v: `${r.name}, następna faza: ${r.nextName}`, at: n }; }),
  i('benner', 'Cykl Bennera', '', 'Stary kalendarz lat dobrych i trudnych. Ciekawostka.', (n) => { const b = bennerPosition(new Date(n).getUTCFullYear()); return { v: `${b.now}; następny dobry rok ${b.nextGood}, trudny ${b.nextHard}, panika ${b.nextPanic}`, at: n }; }),
  i('death_cross', 'Krzyż śmierci', '', 'Średnia 50 dni przecina w dół średnią 200 dni.', () => { const e = deathCrosses(C()).at(-1); return e ? { v: `ostatni ${date(e.at)}`, at: lastT(C()) } : null; }),
  // --- on-chain ---
  i('mvrv_z', 'MVRV Z-Score', '', 'Poniżej 0 to historyczne dna, powyżej 6 szczyty.', () => lastOf(S('mvrv-zscore'), 2)),
  i('nupl', 'NUPL', '', 'Ile rynek ma papierowego zysku. Ujemny = kapitulacja.', () => lastOf(S('nupl'), 3)),
  i('puell', 'Puell Multiple', '', 'Przychód kopaczy na tle roku. Nisko bywa blisko dna.', () => lastOf(S('puell-multiple'), 2)),
  i('realized_price', 'Cena realizowana', '', 'Średni koszt wszystkich monet.', () => { const r = realizedHistory().at(-1) ?? S('realized-price').at(-1), p = px(); return r ? { v: `${usd(r[1])}${p == null ? '' : `, cena ${sgn((p / r[1] - 1) * 100, 0, '%')}, ${capitulationIndex(r[1], p).zone}`}`, at: r[0] } : null; }),
  i('holder_costs', 'Koszt posiadaczy', '', 'Średnia cena zakupu różnych grup.', () => { const s = S('sth-realized-price').at(-1), l = S('lth-realized-price').at(-1), t = S('true-market-mean').at(-1); return s || l || t ? { v: list([s && `krótkoterminowi ${usd(s[1])}`, l && `długoterminowi ${usd(l[1])}`, t && `średnia rynkowa ${usd(t[1])}`]), at: s?.[0] ?? l?.[0] ?? t?.[0] } : null; }),
  i('trend_filter', 'Strategia trendu dziś', '', 'Reguła: BTC nad poziomem, gotówka pod nim. To test reguły, nie rada.', () => { const c = compareFrom(0); return c.sth || c.sma ? { v: list([c.sth && `koszt krótkoterminowych: ${c.sth.inMarket ? 'w BTC' : 'w gotówce'}`, c.sma && `średnia 100 dni: ${c.sma.inMarket ? 'w BTC' : 'w gotówce'}`]), at: lastT(C()) } : null; }),
  i('hash_ribbons', 'Hash Ribbons', '', 'Czy górnicy się poddają. Koniec kapitulacji bywał dobrym momentem.', () => { const h = cachedHashrate()?.pts ?? [], r = hashRibbons(h); return r ? { v: `${r.state === 'capitulation' ? 'kapitulacja górników' : r.state === 'recovery' ? 'odbicie po kapitulacji' : 'spokojnie'}${r.since ? `, od ${date(r.since)}` : ''}`, at: lastT(h) } : null; }),
  i('stablecoins', 'Stablecoiny', '', 'Dolary czekające w krypto.', () => { const s = cachedStables()?.pts ?? [], l = s.at(-1); if (!l) return null; const g = stableDomSignal(stableDominance(s, C())); return { v: `${fx(l[1], 0)} mld USD, 30 dni ${sgn(pctOver(s, 30), 1, '%')}${g ? `, udział względem BTC ${fx(g.now, 1)}%` : ''}`, at: l[0] }; }),
  i('exchange_balance', 'BTC na giełdach', 'mln BTC', 'Spadek = monety trafiają do portfeli.', () => lastOf(cachedExBal()?.pts ?? [], 2, 1e-6)),
  i('bottom_gauges', 'CVDD i CBBI', '', 'CVDD to cena z dawnych den, CBBI blisko 100 to szczyt.', () => { const a = cachedWooCvdd()?.pts.at(-1), b = cachedCbbi()?.pts.at(-1); return a || b ? { v: list([a && `CVDD ${usd(a[1])}`, b && `CBBI ${fx(b[1], 2)}`]), at: a?.[0] ?? b?.[0] } : null; }),
  // --- ETF i skarbce ---
  i('etf_flow', 'Przepływy ETF', 'BTC', 'Plus = fundusze kupują, minus = oddają.', () => { const f = S('etf-flow-btc'), s = (n: number): string => sgn(f.slice(-n).reduce((a, x) => a + x[1], 0), 0); return f.length ? { v: `ostatni dzień ${s(1)}, 5 sesji ${s(5)}, 20 sesji ${s(20)}${(() => { const m = monthlySums(f).at(-1); return m ? `, ten miesiąc ${sgn(m[1], 0)}` : ''; })()}`, at: lastT(f) } : null; }),
  i('etf_total', 'BTC w funduszach ETF', 'mln BTC', 'Ile trzymają wszystkie fundusze razem.', () => lastOf(S('etf-btc-total'), 3, 1e-6)),
  i('cme_basis', 'Baza CME', '% rocznie', 'O ile kontrakt jest droższy od BTC.', () => lastOf(cachedBasis()?.pts ?? [], 1)),
  i('treasuries', 'BTC w spółkach i rządach', '', 'Publiczne skarbce, nie Twoje monety.', () => { const t = cachedTreasury(), g = cachedGovernments(); return t?.strategy != null || g ? { v: list([t?.strategy != null && `Strategy ${Math.round(t.strategy).toLocaleString('pl-PL')} BTC`, g && `rządy ${Math.round(g.total).toLocaleString('pl-PL')} BTC`].map((x) => x || null)), at: t?.at ?? g?.at } : null; }),
  // --- nastroje ---
  i('fng', 'Strach i chciwość', '0-100', '0 = skrajny strach, 100 = skrajna chciwość.', (n) => { const f = getData().ext?.fng?.value; if (f != null) return { v: f, at: n }; return lastOf(cachedFng()?.pts ?? [], 0); }),
  i('interest', 'Zainteresowanie Bitcoinem', '0-100', 'Odsłony w Wikipedii na tle lat od 2015.', () => { const w = cachedInterest(), s = w ? interestScore(w.pts) : null; return s ? { v: s.score, at: lastT(w!.pts) } : null; }),
  i('social_risk', 'Ryzyko społeczne', '0-1', 'Uwaga tłumu. Poniżej 0,1 to apatia.', (n) => { const c = crowdInputs(n); return c.social == null ? null : { v: fx(c.social, 2), at: lastT(cachedInterest()?.pts) }; }),
  i('street', 'Ton prasy', '', 'Czy prasa pisze o Bitcoinie dobrze, czy źle. Ujemny = źle.', () => lastOf(cachedStreet()?.tone ?? [], 2)),
  i('capitulation', 'Ostatnia kapitulacja', '', 'Spadkowy dzień z ogromnym obrotem.', () => { const e = dailyCapitulations().at(-1), p = px(); return e ? { v: `${date(e.t)}${p == null ? '' : `, cena od tamtej pory ${sgn((p / e.close - 1) * 100, 1, '%')}`}`, at: lastT(C()) } : null; }),
  i('leverage', 'Napięcie dźwigni', '0-100', 'Powyżej 70 rynek jest przegrzany kredytem.', () => { const c = cachedLev(); if (!c) return null; const s = levScore(c); return s.score == null ? null : { v: `${fx(s.score, 0)}${s.f7 == null ? '' : `; finansowanie ${sgn(s.f7, 1, '%')} rocznie`}${s.oiNow == null ? '' : `; otwarte pozycje ${fx(s.oiNow, 1)} mld USD`}${s.lsNow == null ? '' : `; long do short ${fx(s.lsNow, 2)}`}`, at: c.at }; }),
  i('dvol', 'Zmienność DVOL', '%', 'Jakiej zmienności spodziewa się rynek opcji.', () => lastOf(cachedDvol()?.pts ?? [], 0)),
  i('options_expiry', 'Najbliższe wygasanie opcji', '', 'W dniu dużego wygasania cena bywa nerwowa.', (n) => { const o = cachedOptions(), e = o?.expiries.find((x) => x.exp > n); return o && e ? { v: `${date(e.exp)}, ${fx(e.notional / 1e9, 1)} mld USD${e.maxPain == null ? '' : `, max pain ${usd(e.maxPain)}`}`, at: o.at } : null; }),
  // --- altcoiny ---
  i('alt_season', 'Indeks altcoinów', '0-100', 'Od 75 sezon altcoinów, do 25 sezon Bitcoina.', () => { const a = cachedAlt(); return a ? { v: `${fx(a.index, 0)} (${altSeasonLabel(a.index).label})`, at: a.at } : null; }),
  i('alt_risk', 'Ryzyko altcoinów', '0-1', 'Ryzyko dużych monet. 0 = tanio, 1 = drogo.', () => { const a = cachedAlt(), r = a?.coins.filter((c) => c.risk != null).slice(0, 30); return a && r?.length ? { v: cut(list(r.map((c) => `${c.sym} ${fx(c.risk!, 2)}`))), at: a.at } : null; }),
  i('eth', 'ETH na tle BTC', '', 'Gdy ETH traci do BTC, altcoiny zwykle też tracą.', () => { const e = cachedPair('ETH/USD', '1d'); if (!e) return null; const s = ethStats(e.rows.map((k) => [k[0], k[4]] as Point), C()); return s ? { v: `${usd(e.rows.at(-1)![4])}, ${sgn(s.ddAth, 0, '%')} od szczytu${s.ratio == null ? '' : `, ${fx(s.ratio, 4)} BTC`}, ${plain(s.phase)}`, at: e.at } : null; }),
  // --- makro ---
  i('macro_events', 'Najbliższe wydarzenia makro', '', 'Daty publikacji i decyzji w USA, czas z telefonu.', (n) => { const e = upcoming(8, n); return e.length ? { v: list(e.map((x) => `${x.short} ${when(x.t)}`)), at: n } : null; }),
  i('crypto_regulation', 'Najbliższe regulacje krypto', '', 'Terminy, które mogą dotyczyć rynku.', (n) => { const r = regsSoon(400, n).slice(0, 4); return r.length ? { v: list(r.map((x) => `${x.title} (${x.region}) za ${regDays(x, n)} dni`)), at: n } : null; }),
  i('policy_stance', 'Polityka Fed', '0-100', '0 = jastrząb (drogi pieniądz), 100 = gołąb (tani pieniądz).', (n) => { const s = stanceAt((id) => getData().macro?.[id]?.pts, n, pubDates()); return s ? { v: `${fx(s.score, 0)}, ${stanceZone(s.score).name}`, at: lastT(M('DGS2')) } : null; }),
  i('aggregate', 'Agregat rynku światowego', '0-1', '0 = kryzys, 1 = dodruk i pompowanie.', () => { const l = history().line; const p = l.at(-1); return p ? { v: `${fx(p[1], 2)}, ${pulseZone(p[1]).name}`, at: p[0] } : null; }),
  i('aggregate_pillars', 'Filary agregatu', '0-1', 'Z czego składa się agregat.', () => { const h = history(), w = worldNow(h); const v = list(WORLD.map((x) => (w[x.id] == null ? null : `${x.name} ${fx(w[x.id]!, 2)}`))); return v ? { v, at: lastT(h.line) } : null; }),
  i('net_liquidity', 'Płynność netto Fed', 'bln USD', 'Ile pieniędzy z Fed krąży w rynku.', () => { const p = net(), l = p.at(-1); return l ? { v: `${fx(l[1] / 1000, 2)}, 13 tygodni ${sgn(pctOver(p, 91), 1, '%')}`, at: l[0] } : null; }),
  i('global_liquidity', 'Płynność Fed, EBC i BoJ', 'bln USD', 'Trzy największe banki centralne razem.', () => { const p = globalLiquidity(net(), M('ECBASSETSW'), M('DEXUSEU'), M('JPNASSETS'), M('DEXJPUS')), l = p.at(-1); return l ? { v: `${fx(l[1] / 1000, 2)}, 13 tygodni ${sgn(pctOver(p, 91), 1, '%')}`, at: l[0] } : null; }),
  i('money_supply', 'Podaż pieniądza M2', '% r/r', 'Jak szybko przybywa dolarów.', () => lastOf(yoy(M('M2SL')), 1)),
  i('dollar', 'Dolar', '', 'Szeroki indeks. Silny dolar zwykle ciąży BTC.', () => { const p = M('DTWEXBGS'), l = p.at(-1); return l ? { v: `${fx(l[1], 1)}, 3 miesiące ${sgn(pctOver(p, 91), 1, '%')}`, at: l[0] } : null; }),
  i('rates', 'Stopy procentowe USA', '%', 'Stopa Fed i rentowności obligacji.', () => { const r: Array<[string, string]> = [['stopa Fed', 'DFEDTARU'], ['2 lata', 'DGS2'], ['10 lat', 'DGS10'], ['realna 10 lat', 'DFII10'], ['bon 3 miesiące', 'DGS3MO']]; const v = list(r.map(([n, id]) => { const l = M(id).at(-1); return l ? `${n} ${fx(l[1], 2)}` : null; })); return v ? { v, at: lastT(M('DGS10')) } : null; }),
  i('credit_spreads', 'Spready kredytowe', 'pp', 'Rosną, gdy rynek boi się bankructw.', () => { const h = M('BAMLH0A0HYM2').at(-1), c = M('BAMLH0A3HYC').at(-1); return h ? { v: `obligacje śmieciowe ${fx(h[1], 2)}${c ? `, najsłabsze firmy ${fx(c[1], 2)}` : ''}`, at: h[0] } : null; }),
  i('stable_yield', 'Oprocentowanie dolara w krypto', '%', 'USDC w Aave.', () => lastOf(cachedStableYield().USDC ?? [], 2)),
  i('yield_curve', 'Krzywa rentowności', '', 'Odwrócona krzywa często wyprzedzała recesję.', () => { const s = bondSentence((id) => getData().macro?.[id]?.pts); return s ? { v: plain(s), at: lastT(M('DGS10')) } : null; }),
  i('recession_prob', 'Szansa recesji w USA w 12 miesięcy', '%', 'Model Fed z Nowego Jorku. Powyżej 30% to ostrzeżenie.', () => { const p = recessionProbNow(M('T10Y3M')); return p == null ? null : { v: fx(p * 100, 0), at: lastT(M('T10Y3M')) }; }),
  i('macro_stress', 'Stres makro', '0-1', 'Kredyt, praca, wyceny i zadłużenie w jednym wyniku.', () => { const s = stressRows((id) => getData().macro?.[id]?.pts); return s.total == null ? null : { v: `${fx(s.total, 2)}; najwyżej: ${s.rows.filter((r) => r.score != null).sort((a, b) => b.score! - a.score!).slice(0, 3).map((r) => r.d.name).join(', ')}`, at: lastT(M('NFCI')) }; }),
  i('business_cycle', 'Zegar koniunktury', '', 'Faza gospodarki USA i co zwykle wtedy działa.', (n) => { const c = clockTrail(M('UNRATE'), M('ICSA'), M('CPIAUCSL'), 0, n, M('INDPRO')).at(-1); return c ? { v: `${PHASES[c.phase].name}. ${plain(PHASES[c.phase].text)}`, at: lastT(M('UNRATE')) } : null; }),
  i('labour_inflation', 'Praca i inflacja w USA', '', 'Bezrobocie, reguła Sahm i inflacja CPI.', () => { const u = M('UNRATE').at(-1), s = sahmSeries(M('UNRATE')).at(-1), c = yoy(M('CPIAUCSL')).at(-1); return u || c ? { v: list([u && `bezrobocie ${fx(u[1], 1)}%`, s && `Sahm ${fx(s[1], 2)}`, c && `CPI ${fx(c[1], 1)}% r/r`]), at: u?.[0] ?? c?.[0] } : null; }),
  // --- rynki ---
  i('correlations', 'Z czym porusza się BTC', '-1 do 1', 'Korelacja z 90 sesji. 1 = razem, -1 = odwrotnie.', () => { const f = (n: string, id: string, m: 'log' | 'diff' = 'log') => { const v = rollingCorrelation(C(), M(id), 90, m).at(-1); return v ? `${n} ${sgn(v[1], 2)}` : null; }; const v = list([f('Nasdaq', 'NASDAQCOM'), f('S&P 500', 'SP500'), f('dolar', 'DTWEXBGS'), f('rentowność 10 lat', 'DGS10', 'diff')]); return v ? { v, at: lastT(M('NASDAQCOM')) } : null; }),
  i('links', 'Sieć powiązań', '', 'Co dziś pcha BTC w górę albo w dół. Przypuszczenie, nie pewność.', (n) => { const l = linksLine(); return l ? { v: l, at: lastT(C()) ?? n } : null; }),
  i('gold', 'Złoto', '', 'Cena uncji i ile uncji kosztuje jeden BTC.', () => { const g = goldP(), l = g.at(-1), b = ratioSeries(C(), g, 2).at(-1); return l ? { v: `${usd(l[1])}${b ? `, 1 BTC = ${fx(b[1], 1)} uncji` : ''}`, at: l[0] } : null; }),
  i('stocks', 'Akcje w USA', '', 'S&P 500, Nasdaq i producenci chipów.', () => { const f = (n: string, p: Point[]) => { const l = p.at(-1); return l ? `${n} ${Math.round(l[1]).toLocaleString('pl-PL')}, 3 miesiące ${sgn(pctOver(p, 91), 1, '%')}` : null; }; const v = list([f('S&P 500', M('SP500')), f('Nasdaq', M('NASDAQCOM')), f('SOXX', cachedEquity('SOXX'))]); return v ? { v, at: lastT(M('SP500')) } : null; }),
  i('commodities', 'Ryzyko surowców', '0-1', 'Cena na tle średniej z 4 lat. 0 = tanio, 1 = drogo.', () => { const v = COMMODITIES.map((c) => { const s = c.id === 'GOLD' ? monthly(goldP()) : c.id.startsWith('P') ? M(c.id) : monthly(M(c.id)); const r = assetRisk(s, 48).at(-1); return r ? `${c.name} ${fx(r[1], 2)}` : null; }); return v.some(Boolean) ? { v: list(v), at: lastT(M('PCOPPUSDM')) ?? lastT(goldP()) } : null; }),
  i('bottom_order', 'Kolejność dołków', '', 'W bessach płynność wracała najpierw do złota, potem do akcji, na końcu do BTC.', () => { const r = ([['złoto', goldP()], ['S&P 500', M('SP500')], ['BTC', C()]] as Array<[string, Point[]]>).map(([n, p]) => { const t = assetTurn(p); return t ? `${n}: dołek ${date(t.low[0])}, ${t.turned ? 'odbiło' : 'czeka'}` : null; }); return r.some(Boolean) ? { v: list(r), at: lastT(C()) } : null; }),
  // --- teksty dnia, Chart Lab i raporty ---
  i('morning', 'Rano w 30 sekund', '', 'Skrót dnia, bez kwot.', (n) => { const l = getData().price ? currentMorning(n) : []; return l.length ? { v: cut(plain(l.join(' ')), 2500), at: priceT(n) } : null; }),
  i('memo', 'Memo dnia', '', 'Dłuższe podsumowanie rynku, bez kwot.', (n) => { const m = memoLines(); return m ? { v: cut(plain(`${m.head}. ${m.rows.map(([k, v]) => `${k}: ${v}`).join(' ')}${m.diff.length ? ` Od wczoraj: ${m.diff.join(' ')}` : ''}`), 6000), at: priceT(n) } : null; }),
  i('monthly_report', 'Ostatni pełny miesiąc', '', 'Rynek w poprzednim miesiącu, bez Twoich zakupów.', (n) => { const r = monthRange(1, n), b = change(C(), r), k = change(ar()?.series, r), g = change(goldP(), r), s = change(M('SP500'), r); return b.pct == null ? null : { v: `${r.label}: ${list([`BTC ${sgn(b.pct, 1, '%')}`, k.b == null ? null : `ryzyko na koniec ${fx(k.b, 2)}`, g.pct == null ? null : `złoto ${sgn(g.pct, 1, '%')}`, s.pct == null ? null : `S&P 500 ${sgn(s.pct, 1, '%')}`])}`, at: lastT(C()) }; }),
  i('expert_scenarios', 'Scenariusze ekspertów', '', 'Które scenariusze są najbliżej spełnienia według naszych danych.', (n) => { const o = expertScenarioRows(n).out; return o.share == null ? null : { v: `${o.label}, bycze ${Math.round(o.share * 100)}%`, at: lastT(C()) ?? n }; }),
  i('cowen_odds', 'Szanse według Cowena', '', 'Przypuszczenia z jego odcinków, sprawdzane potem z ceną.', (n) => { const o = cachedOdds(); return o ? { v: cut(list(o.scenariusze.slice(0, 8).map((s) => `${s.n} ${Math.round(s.p * 100)}%`)), 1200), at: Math.min(n, Date.parse(o.dzien)) } : null; }),
  i('lab_markers', 'Markery w Chart Lab', '', 'Daty zaznaczone na wykresie. Numer odpowiada serii o tym samym id.', (n) => { const m = getMarkers().filter((x) => x.on); return m.length ? { v: cut(list(m.map((x, k) => `${k + 1}. ${date(x.t)}${markerLabel(x)}`)), 2500), at: n } : null; }),
  i('alert_lines', 'Poziome linie i alerty ceny', '', 'Poziomy narysowane na BTC w Chart Lab. Przy nich działa alert ceny.', (n) => { const l = labLines(); return l.length ? { v: list(l.map(usd)), at: n } : null; }),
  i('alert_rules', 'Progi alertów', '', 'Kiedy aplikacja ostrzega.', (n) => ({ v: 'zmiana strefy ryzyka co 0,2; ryzyko on-chain poniżej 0,10; napięcie dźwigni powyżej 70; cena przy poziomej linii z Chart Lab', at: n })),
  i('bot', 'Bot CycleMetric', '', 'Ostatnia decyzja bota, bez kwot. Numery to rodzaje decyzji w serii bot_decisions.', () => { const b = cachedBot(), l = b?.decisions.slice().sort((x, y) => dayT(x.data) - dayT(y.data)).at(-1); return b && l ? { v: `${date(dayT(l.data))}: ${BOT_TYPES.find((t) => t.typ === l.typ)?.label ?? l.typ}. Rodzaje: ${BOT_TYPES.map((t, k) => `${k + 1} ${t.label}`).join(', ')}`, at: b.fetchedAt } : null; }),
];

/** Opis markera: wbudowany w całości, a własny tylko gdy nie ma w nim cyfr (mógłby zawierać kwotę albo ilość). */
export const markerLabel = (m: { label: string; custom?: boolean }): string => (m.custom && /\d/.test(m.label) ? ' własny marker' : ` ${plain(m.label).slice(0, 60)}`);

export const ITEM_IDS = ITEMS.map((x) => x.id);
export const SERIES_IDS = SERIES.map((x) => x.id);

export function buildSnapshot(now = Date.now()): JvSnapshot {
  const items: JvItem[] = [];
  for (const def of ITEMS) {
    let r: Out = null;
    try { r = def.get(now); } catch { /* karta bez danych: pozycji nie ma */ }
    if (!r || r.v === '' || (typeof r.v === 'number' && !Number.isFinite(r.v)) || r.at == null || !Number.isFinite(r.at)) continue;
    const value = plain(String(r.v)).replace(/\u00a0|\u202f/g, ' ');
    if (!value || value === '—' || /NaN|undefined|Infinity/.test(value)) continue;
    items.push({ id: def.id, name: def.name, value, unit: r.unit ?? def.unit, updated: iso(Math.min(now, r.at)), note: def.note });
  }
  const snap: JvSnapshot = { schema: 1, app: 'CycleMetric', updated: iso(now), items: items.slice(0, MAX_ITEMS) };
  // Bezpiecznik rozmiaru: najdłuższe teksty (memo, długie cykle) skracamy, a nie wyrzucamy całych pozycji.
  while (bytes(snap) > MAX_BYTES) {
    const big = snap.items.reduce((a, b) => (b.value.length > a.value.length ? b : a));
    big.value = big.value.slice(0, Math.floor(big.value.length / 2)) + '…';
  }
  return snap;
}
const bytes = (o: unknown): number => new TextEncoder().encode(JSON.stringify(o)).length;

export function buildSeries(id: string, now = Date.now()): JvSeries | null {
  const def = SERIES.find((x) => x.id === id);
  if (!def) return null;
  try { return packSeries(def.id, def.name, def.unit, def.note, def.pts(), now); } catch { return null; }
}
