/** Naczynia w sieci powiązań: skąd bierzemy serię, kiedy jest znana i z czym ma wspólne składniki. */
import type { LinkNode } from './links';
import { globalLiquidity, netLiquidity } from './liquidity';
import { stanceAt, type PubDate } from './policyStance';
import { yoy, type Point } from './stats';

const WEEK = 7 * 86_400_000;

export interface NodeInput {
  macro: (id: string) => Point[] | undefined;
  btc: Point[];
  gold: Point[];
  stables: Point[];
  exBal: Point[];
  etf: Point[];
  attention: Point[];
  pub?: PubDate;
}

export const GROUP_COLOR: Record<string, string> = {
  krypto: '#f59e0b', rynki: '#38bdf8', pieniądz: '#22c55e', stopy: '#a78bfa', strach: '#f87171', gospodarka: '#94a3b8',
};

/** Licznik jastrząb–gołąb tydzień po tygodniu (tylko z danych opublikowanych do tego dnia). */
export function stanceHistory(macro: NodeInput['macro'], pub?: PubDate, now = Date.now(), from = Date.UTC(2015, 0, 1)): Point[] {
  const out: Point[] = [];
  for (let t = now - Math.floor((now - from) / WEEK) * WEEK; t <= now; t += WEEK) {
    const s = stanceAt(macro, t, pub);
    if (s) out.push([t, s.score]);
  }
  return out;
}

/** Średnia dwóch ankiet przemysłowych Fed: darmowy zamiennik ISM PMI. */
export function factorySurvey(a: Point[], b: Point[]): Point[] {
  const m = new Map(b);
  return a.filter(([t]) => m.has(t)).map(([t, v]) => [t, (v + m.get(t)!) / 2] as Point);
}

export function linkNodes(d: NodeInput, now = Date.now()): LinkNode[] {
  const g = (id: string): Point[] => d.macro(id) ?? [];
  const net = netLiquidity(g('WALCL'), g('WTREGEN'), g('RRPONTSYD'));
  const N = (id: string, name: string, short: string, group: string, pts: Point[], mode: 'log' | 'diff', lag: number, kin: string[], slow = false): LinkNode => ({ id, name, short, group, pts, mode, lag, kin, slow });
  return [
    N('BTC', 'Bitcoin', 'Bitcoin', 'krypto', d.btc, 'log', 0, ['btc']),
    N('STABLE', 'Stablecoiny', 'Stablecoiny', 'krypto', d.stables, 'log', 1, []),
    N('EXBAL', 'BTC na giełdach', 'Na giełdach', 'krypto', d.exBal, 'log', 1, []),
    N('ETF', 'BTC w ETF-ach', 'W ETF-ach', 'krypto', d.etf, 'log', 2, []),
    N('ATT', 'Uwaga tłumu', 'Uwaga', 'krypto', d.attention, 'log', 31, [], true),
    N('NDQ', 'Nasdaq', 'Nasdaq', 'rynki', g('NASDAQCOM'), 'log', 1, ['akcje']),
    N('GOLD', 'Złoto', 'Złoto', 'rynki', d.gold, 'log', 1, []),
    N('OIL', 'Ropa', 'Ropa', 'rynki', g('DCOILWTICO'), 'log', 4, []),
    // średnia miesięczna, publikowana ok. połowy następnego miesiąca
    N('CU', 'Miedź', 'Miedź', 'rynki', g('PCOPPUSDM'), 'log', 45, [], true),
    N('DXY', 'Dolar', 'Dolar', 'rynki', g('DTWEXBGS'), 'log', 4, ['waluty']),
    N('LIQ', 'Płynność Fed', 'Płyn. Fed', 'pieniądz', net, 'log', 2, ['plyn']),
    N('GLIQ', 'Płynność świata', 'Płyn. świata', 'pieniądz', globalLiquidity(net, g('ECBASSETSW'), g('DEXUSEU'), g('JPNASSETS'), g('DEXJPUS')), 'log', 6, ['plyn', 'waluty']),
    N('M2', 'Pieniądz M2 USA', 'M2 USA', 'pieniądz', g('M2SL'), 'log', 56, [], true),
    N('POLICY', 'Fed: jastrząb → gołąb', 'Fed gołąb', 'stopy', stanceHistory(d.macro, d.pub, now), 'diff', 0, ['stopy', 'praca', 'ceny']),
    N('Y2', 'Rentowność 2Y', '2Y', 'stopy', g('DGS2'), 'diff', 1, ['stopy']),
    N('Y10', 'Rentowność 10Y', '10Y', 'stopy', g('DGS10'), 'diff', 1, ['stopy', 'spread']),
    N('REAL', 'Realna 10Y', 'Realna 10Y', 'stopy', g('DFII10'), 'diff', 1, ['stopy', 'spread']),
    N('CURVE', 'Krzywa 10Y–2Y', 'Krzywa', 'stopy', g('T10Y2Y'), 'diff', 1, ['stopy', 'spread']),
    N('BEI', 'Oczekiwana inflacja', 'Oczek. infl.', 'stopy', g('T10YIE'), 'diff', 1, ['stopy', 'spread', 'ceny']),
    N('VIX', 'Strach giełdy VIX', 'VIX', 'strach', g('VIXCLS'), 'log', 1, ['akcje', 'stres']),
    N('BAA', 'Spread kredytowy', 'Spread', 'strach', g('BAA10Y'), 'diff', 1, ['spread', 'stres']),
    N('NFCI', 'Ciasne finanse NFCI', 'NFCI', 'strach', g('NFCI'), 'diff', 5, ['stres']),
    N('ICSA', 'Wnioski o zasiłek', 'Zasiłki', 'gospodarka', g('ICSA'), 'log', 5, ['praca']),
    N('UNRATE', 'Bezrobocie', 'Bezrobocie', 'gospodarka', g('UNRATE'), 'diff', 36, ['praca'], true),
    N('PMI', 'Przemysł (ankiety Fed)', 'Przemysł', 'gospodarka', factorySurvey(g('GACDFSA066MSFRBPHI'), g('GACDISA066MSFRBNY')), 'diff', 20, [], true),
    N('CPI', 'Inflacja CPI r/r', 'CPI', 'gospodarka', yoy(g('CPIAUCSL')), 'diff', 43, ['ceny'], true),
  ];
}

/**
 * Możliwe mechanizmy (hipotezy z ekonomii, nie dowód). Znak mówi, jakiego związku ta hipoteza oczekuje:
 * gdy dane pokazują odwrotny, piszemy, że wyjaśnienie nie pasuje.
 */
const WHY: Array<[a: string, b: string, sign: 1 | -1, text: string]> = [
  ['BTC', 'NDQ', 1, 'Ci sami inwestorzy traktują BTC i spółki technologiczne jako ryzyko: kupują oba, gdy pieniądz jest tani, i sprzedają oba w strachu.'],
  ['BTC', 'VIX', -1, 'Gdy na giełdzie rośnie strach, fundusze zmniejszają ryzyko, a krypto sprzedaje się najszybciej, bo handluje całą dobę.'],
  ['BTC', 'BAA', -1, 'Droższy kredyt dla firm oznacza mniej pieniędzy na ryzykowne aktywa.'],
  ['BTC', 'NFCI', -1, 'Ciaśniejsze warunki finansowe zmuszają do ograniczania dźwigni.'],
  ['BTC', 'DXY', -1, 'Silny dolar zaciska pieniądz na świecie, bo wiele długów jest w dolarach.'],
  ['BTC', 'GLIQ', 1, 'Nowy pieniądz z banków centralnych szuka zwrotu i część trafia do ryzykownych aktywów.'],
  ['BTC', 'LIQ', 1, 'Więcej rezerw w bankach USA ułatwia pożyczanie i kupowanie ryzykownych aktywów.'],
  ['BTC', 'M2', 1, 'Więcej pieniądza w obiegu z czasem podnosi ceny aktywów o stałej podaży.'],
  ['BTC', 'STABLE', 1, 'Nowe stablecoiny to dolary, które weszły do krypto. Bywa też odwrotnie: rosnąca cena przyciąga kapitał.'],
  ['BTC', 'EXBAL', -1, 'BTC wypływające z giełd zwykle idzie do przechowania, więc mniej jest na sprzedaż.'],
  ['BTC', 'ETF', 1, 'Fundusze ETF muszą kupić BTC na każdy napływ. Napływy same też gonią cenę.'],
  ['BTC', 'ATT', 1, 'Rosnąca cena przyciąga uwagę, a uwaga nowych kupujących.'],
  ['BTC', 'GOLD', 1, 'Oba bywają kupowane jako ochrona przed psuciem pieniądza.'],
  ['BTC', 'REAL', -1, 'Wyższy pewny zysk z obligacji po inflacji zniechęca do aktywów bez odsetek.'],
  ['BTC', 'Y2', -1, 'Rynek spodziewa się wyższych stóp Fed, więc pieniądz drożeje.'],
  ['BTC', 'POLICY', 1, 'Dane skłaniające Fed do obniżek zapowiadają tańszy pieniądz.'],
  ['BTC', 'PMI', 1, 'Ożywienie w przemyśle zwiększa apetyt na ryzyko.'],
  ['GOLD', 'REAL', -1, 'Złoto nie płaci odsetek, więc traci, gdy realny zysk z obligacji rośnie.'],
  ['GOLD', 'Y2', -1, 'Złoto nie płaci odsetek, więc traci, gdy rosną oczekiwane stopy.'],
  ['GOLD', 'Y10', -1, 'Złoto nie płaci odsetek, więc traci, gdy rentowności rosną.'],
  ['GOLD', 'DXY', -1, 'Złoto jest wyceniane w dolarze: słabszy dolar podnosi jego cenę.'],
  ['OIL', 'BEI', 1, 'Droższe paliwo podnosi ceny w sklepach, więc rynek oczekuje wyższej inflacji.'],
  ['OIL', 'CPI', 1, 'Paliwo jest częścią koszyka inflacji i podnosi koszty transportu.'],
  ['OIL', 'DXY', -1, 'Ropa jest wyceniana w dolarze, a kraje eksportujące ropę mają mocniejsze waluty, gdy drożeje.'],
  ['CU', 'DXY', -1, 'Miedź jest wyceniana w dolarze: słabszy dolar podnosi jej cenę.'],
  ['CU', 'PMI', 1, 'Fabryki zużywają miedź, więc ożywienie w przemyśle zwiększa popyt.'],
  ['CU', 'BEI', 1, 'Mocna gospodarka podnosi i popyt na miedź, i oczekiwaną inflację.'],
  ['NDQ', 'BAA', -1, 'Gdy firmom trudniej pożyczać, spadają i zyski, i wyceny akcji.'],
  ['NDQ', 'NFCI', -1, 'Ciasne finanse oznaczają mniej kredytu na kupowanie akcji.'],
  ['NDQ', 'DXY', -1, 'W strachu kapitał ucieka z akcji do dolara.'],
  ['NDQ', 'BEI', 1, 'Oczekiwania inflacji i akcje rosną razem, gdy rynek wierzy we wzrost.'],
  ['NDQ', 'OIL', 1, 'Popyt na ropę i zyski firm rosną razem z gospodarką.'],
  ['DXY', 'VIX', 1, 'W strachu świat kupuje dolary jako bezpieczną przystań.'],
  ['DXY', 'BAA', 1, 'W stresie kredytowym rośnie popyt na dolary do spłaty długów.'],
  ['DXY', 'NFCI', 1, 'Drogi dolar sam zacieśnia warunki finansowe na świecie.'],
  ['DXY', 'Y2', 1, 'Wyższe stopy w USA przyciągają kapitał do dolara.'],
  ['DXY', 'REAL', 1, 'Wyższy realny zysk z obligacji USA przyciąga kapitał do dolara.'],
  ['BEI', 'VIX', -1, 'W panice rynek obawia się recesji, a ta obniża inflację.'],
  ['BEI', 'NFCI', -1, 'Ciasne finanse hamują popyt, więc rynek oczekuje niższej inflacji.'],
  ['Y2', 'VIX', -1, 'W strachu inwestorzy kupują obligacje i liczą na obniżki stóp.'],
  ['Y10', 'VIX', -1, 'W strachu inwestorzy kupują obligacje jako bezpieczną przystań.'],
  ['Y2', 'CPI', 1, 'Wyższa inflacja zmusza Fed do wyższych stóp.'],
  ['LIQ', 'NDQ', 1, 'Więcej rezerw w bankach ułatwia kupowanie akcji.'],
  ['M2', 'UNRATE', 1, 'W kryzysie rząd i Fed drukują pieniądze, bo rośnie bezrobocie.'],
];
export function whyLink(a: string, b: string, r: number): { text: string; fits: boolean } | null {
  const w = WHY.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return w ? { text: w[3], fits: Math.sign(r) === w[2] } : null;
}

