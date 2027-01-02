import { reservesGdp, reservesStress } from './signals2412';
import { valueAt, type Point } from './stats';

/**
 * Panel stresu finansowego i ryzyka recesji (wzorowany na „Macro Recession Risk Dashboard” ITC
 * i memo Cowena). Każdy wskaźnik dostaje ocenę 0–1: miejsce bieżącej wartości w historii (percentyl),
 * odwrócone tam, gdzie niska wartość oznacza kłopot. Wynik łączny to średnia.
 */
export interface StressDef { id: string; name: string; badHigh: boolean; note: string; unit: string; dec: number;
  /** ocena 0–1 z progów zamiast z percentyla, gdy historia nie jest porównywalna */ score?: (v: number) => number }

export const STRESS: StressDef[] = [
  { id: 'NFCI', name: 'Warunki finansowe (NFCI, Chicago Fed)', badHigh: true, note: 'powyżej 0 = ciaśniej niż średnio', unit: '', dec: 2 },
  { id: 'STLFSI4', name: 'Stres finansowy (St. Louis Fed)', badHigh: true, note: 'powyżej 0 = stres', unit: '', dec: 2 },
  { id: 'BAMLH0A0HYM2', name: 'Spread obligacji HY', badHigh: true, note: 'rośnie przed recesjami', unit: 'pp', dec: 2 },
  { id: 'BAMLH0A3HYC', name: 'Spread CCC i niżej', badHigh: true, note: 'najsłabsze firmy, pierwszy sygnał', unit: 'pp', dec: 2 },
  { id: 'SAHMREALTIME', name: 'Reguła Sahm', badHigh: true, note: '0,5 i więcej = recesja się zaczęła', unit: 'pp', dec: 2 },
  { id: 'T10Y3M', name: 'Krzywa 10Y–3M', badHigh: false, note: 'odwrócona (poniżej 0) zwykle przed recesją', unit: 'pp', dec: 2 },
  { id: 'DRTSCILM', name: 'Banki zaostrzają kredyt (SLOOS)', badHigh: true, note: '% banków zaostrzających warunki', unit: '%', dec: 1 },
  { id: 'UMCSENT', name: 'Nastroje konsumentów (Michigan)', badHigh: false, note: 'nisko = słaby popyt', unit: 'pkt', dec: 1 },
  { id: 'USEPUINDXD', name: 'Niepewność polityki gosp. (EPU)', badHigh: true, note: 'indeks z artykułów prasowych', unit: 'pkt', dec: 0 },
  { id: 'T10YIE', name: 'Oczekiwana inflacja 10 lat', badHigh: true, note: 'wysoka = mniej miejsca na obniżki', unit: '%', dec: 2 },
  { id: 'INT_TAX', name: 'Odsetki od długu USA / wpływy z podatków', badHigh: true, note: 'ile z każdego dolara podatków idzie na odsetki; wysoko = presja na dodruk i słabszy dolar', unit: '%', dec: 1 },
  { id: 'DEBT_YOY', name: 'Dług federalny USA, wzrost r/r', badHigh: true, note: 'szybki wzrost długu to argument za twardymi aktywami (złoto, BTC)', unit: '%', dec: 1 },
  { id: 'INT_DEF', name: 'Odsetki od długu USA / wydatki obronne', badHigh: true, note: 'powyżej 100% = państwo płaci więcej odsetek niż na armię (Ferguson: tak kończyły imperia)', unit: '%', dec: 0 },
  { id: 'BUFFETT', name: 'Wycena akcji USA do PKB (wskaźnik Buffetta)', badHigh: true, note: 'wartość akcji spółek / PKB; rekordy jak w 1929 i 2000 = mało miejsca na błąd (McGlone)', unit: '%', dec: 0 },
  { id: 'FED_NEUTRAL', name: 'Stopa Fed ponad neutralną (FOMC)', badHigh: true, note: 'stopa Fed minus stopa „długookresowa” z projekcji FOMC; dodatnia = polityka hamuje gospodarkę', unit: 'pp', dec: 2 },
  { id: 'CLAIMS_RISE', name: 'Wnioski o zasiłek ponad dołkiem roku', badHigh: true, note: 'średnia 4 tyg. względem najniższej z 52 tyg.; +20–30% wyprzedzało recesje (memo Cowena, maj 2026)', unit: '%', dec: 1 },
  { id: 'ENERGY_YOY', name: 'Inflacja energii r/r (CPI energia)', badHigh: true, note: 'BLS przez FRED, darmowy odpowiednik danych EIA; drożejąca energia wiąże Fedowi ręce', unit: '%', dec: 1 },
  { id: 'RES_GDP', name: 'Rezerwy banków USA do PKB', badHigh: false, note: 'poniżej 10% ostrzeżenie, poniżej 8% strefa zagrożenia: we wrześniu 2019 zabrakło gotówki w repo i Fed wrócił do dodruku', unit: '%', dec: 1, score: reservesStress },
  { id: 'EPUTRADE', name: 'Niepewność handlowa (cła, wojny handlowe)', badHigh: true, note: 'indeks z artykułów o cłach i polityce handlowej; skoki zbiegały się z ucieczką od ryzyka (2018, 2025)', unit: 'pkt', dec: 0 },
  { id: 'EPUMONETARY', name: 'Niepewność polityki Fed (EPU)', badHigh: true, note: 'indeks z artykułów o stopach i banku centralnym; wysoko = duzi inwestorzy odkładają decyzje', unit: 'pkt', dec: 0 },
  { id: 'EPUNATSEC', name: 'Napięcie geopolityczne (EPU, bezpieczeństwo)', badHigh: true, note: 'indeks z artykułów o wojnach, terroryzmie i obronie USA; zastępuje ręczną listę wydarzeń', unit: 'pkt', dec: 0 },
];

/** Percentyl ostatniej wartości w całej historii serii (0–1). */
export function percentileLast(pts: Point[]): number | null {
  if (pts.length < 20) return null;
  const v = pts[pts.length - 1][1];
  let below = 0;
  for (const [, x] of pts) if (x < v) below++;
  return below / (pts.length - 1);
}

/** Ocena 0–1 ostatniej wartości: z progów wskaźnika albo z percentyla w historii. */
export function stressScore(d: StressDef, pts: Point[]): number | null {
  if (d.score) return pts.length ? d.score(pts[pts.length - 1][1]) : null;
  const p = percentileLast(pts);
  return p == null ? null : d.badHigh ? p : 1 - p;
}

export interface StressRow { d: StressDef; value: number | null; at: number | null; score: number | null }

/** Serie liczone z dwóch innych (sugestie #48 i #37). */
export function derived(id: string, get: (id: string) => Point[] | undefined): Point[] | undefined {
  if (id === 'INT_TAX') {
    return quarterRatio(get('A091RC1Q027SBEA'), get('W006RC1Q027SBEA'), 100);
  }
  if (id === 'INT_DEF') return quarterRatio(get('A091RC1Q027SBEA'), get('FDEFX'), 100);
  if (id === 'BUFFETT') return quarterRatio(get('NCBEILQ027S'), get('GDP'), 0.1); // mln USD / (mld USD × 1000) × 100
  if (id === 'FED_NEUTRAL') return fedVsNeutral(get('DFEDTARU') ?? [], get('FEDTARMDLR') ?? []);
  if (id === 'CLAIMS_RISE') return claimsRise(get('ICSA') ?? []);
  if (id === 'ENERGY_YOY') return yoySeries(get('CPIENGSL') ?? []);
  if (id === 'RES_GDP') return reservesGdp(get('TOTRESNS') ?? [], get('GDP') ?? []);
  if (id === 'DEBT_YOY') {
    const d = get('GFDEBTN') ?? [];
    return d.slice(4).map(([t, v], i) => [t, (v / d[i][1] - 1) * 100] as Point);
  }
  return get(id);
}

/** Iloraz dwóch serii kwartalnych z tą samą datą kwartału, razy `k`. */
export function quarterRatio(a: Point[] | undefined, b: Point[] | undefined, k: number): Point[] {
  const m = new Map((b ?? []).map(([t, v]) => [t, v]));
  return (a ?? []).filter(([t]) => m.get(t)).map(([t, v]) => [t, (v / m.get(t)!) * k] as Point);
}

/**
 * Stopa Fed (środek przedziału) minus stopa neutralna z projekcji FOMC (mediana „longer run”), co miesiąc.
 * Sugestie #118 i #128: jak bardzo polityka hamuje gospodarkę względem poziomu „ani nie grzeje, ani nie chłodzi”.
 */
export function fedVsNeutral(upper: Point[], neutral: Point[]): Point[] {
  if (!upper.length || !neutral.length) return [];
  const out: Point[] = [];
  let lastMonth = -1;
  for (let i = upper.length - 1; i >= 0; i--) {
    const [t, v] = upper[i];
    const d = new Date(t), mk = d.getUTCFullYear() * 12 + d.getUTCMonth();
    if (mk === lastMonth) continue;
    lastMonth = mk;
    const n = valueAt(neutral, t);
    if (n != null) out.push([t, v - 0.125 - n]);
  }
  return out.reverse();
}

export function stressRows(get: (id: string) => Point[] | undefined): { rows: StressRow[]; total: number | null } {
  const rows = STRESS.map((d) => {
    const pts = derived(d.id, get) ?? [];
    const last = pts[pts.length - 1];
    return { d, value: last ? last[1] : null, at: last ? last[0] : null, score: stressScore(d, pts) };
  });
  const s = rows.filter((r) => r.score != null);
  return { rows, total: s.length ? s.reduce((a, r) => a + r.score!, 0) / s.length : null };
}

/** Zmiana r/r w % dla serii miesięcznej (12 obserwacji wstecz). */
export function yoySeries(m: Point[]): Point[] {
  return m.slice(12).map(([t, v], i) => [t, (v / m[i][1] - 1) * 100] as Point);
}

/** Średnia 4-tygodniowa wniosków o zasiłek w % ponad najniższą średnią z ostatnich 52 tygodni. */
export function claimsRise(icsa: Point[]): Point[] {
  const avg: Point[] = [];
  for (let i = 3; i < icsa.length; i++) avg.push([icsa[i][0], (icsa[i][1] + icsa[i - 1][1] + icsa[i - 2][1] + icsa[i - 3][1]) / 4]);
  const out: Point[] = [];
  for (let i = 51; i < avg.length; i++) {
    let lo = Infinity;
    for (let j = i - 51; j <= i; j++) lo = Math.min(lo, avg[j][1]);
    out.push([avg[i][0], (avg[i][1] / lo - 1) * 100]);
  }
  return out;
}

export interface LatePart { name: string; value: string; score: number; group: 'inflacja' | 'praca' }
export interface LateCycle { score: number | null; parts: LatePart[]; label: string; trap: boolean }

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const lastV = (p: Point[]): number | null => (p.length ? p[p.length - 1][1] : null);

/**
 * Kruchość późnego cyklu (sugestie #195, #199, #186, #187, #198; memo Cowena z maja 2026):
 * inflacja przyspiesza (CPI, bazowa, energia) i jednocześnie słabnie rynek pracy (zasiłki, bezrobocie).
 * Każdy składnik 0–1 według prostych progów, wynik to średnia. „Pułapka Fed”: obie grupy naraz powyżej 0,5.
 */
export function lateCycle(get: (id: string) => Point[] | undefined): LateCycle {
  const parts: LatePart[] = [];
  const cpi = yoySeries(get('CPIAUCSL') ?? []);
  if (cpi.length > 7) {
    const d = cpi[cpi.length - 1][1] - cpi[cpi.length - 7][1];
    parts.push({ name: 'CPI r/r przyspiesza (6 mies.)', value: `${cpi[cpi.length - 1][1].toFixed(1)}% · ${d >= 0 ? '+' : ''}${d.toFixed(1)} pp`, score: clamp01((d + 0.5) / 1.5), group: 'inflacja' });
  }
  const core = lastV(yoySeries(get('CPILFESL') ?? []));
  if (core != null) parts.push({ name: 'Inflacja bazowa ponad celem 2%', value: `${core.toFixed(1)}%`, score: clamp01((core - 2) / 2), group: 'inflacja' });
  const en = lastV(yoySeries(get('CPIENGSL') ?? []));
  if (en != null) parts.push({ name: 'Inflacja energii r/r', value: `${en.toFixed(1)}%`, score: clamp01((en + 5) / 20), group: 'inflacja' });
  const cl = lastV(claimsRise(get('ICSA') ?? []));
  if (cl != null) parts.push({ name: 'Zasiłki ponad dołkiem roku', value: `+${cl.toFixed(0)}%`, score: clamp01(cl / 30), group: 'praca' });
  const u = get('UNRATE') ?? [];
  if (u.length >= 15) {
    const a3 = (u[u.length - 1][1] + u[u.length - 2][1] + u[u.length - 3][1]) / 3;
    let lo = Infinity;
    for (let i = u.length - 14; i < u.length - 2; i++) lo = Math.min(lo, (u[i][1] + u[i + 1][1] + u[i + 2][1]) / 3);
    const s = a3 - lo;
    parts.push({ name: 'Bezrobocie ponad dołkiem (jak reguła Sahm)', value: `+${s.toFixed(2)} pp`, score: clamp01(s / 0.5), group: 'praca' });
  }
  if (!parts.length) return { score: null, parts, label: 'brak danych', trap: false };
  const score = parts.reduce((a, p) => a + p.score, 0) / parts.length;
  const g = (k: LatePart['group']): number | null => { const x = parts.filter((p) => p.group === k); return x.length ? x.reduce((a, p) => a + p.score, 0) / x.length : null; };
  const inf = g('inflacja'), lab = g('praca');
  const trap = inf != null && lab != null && inf >= 0.5 && lab >= 0.5;
  const label = trap ? 'pułapka Fed: inflacja i słabnąca praca naraz' : score >= 0.6 ? 'wysoka' : score >= 0.35 ? 'rośnie' : 'niska';
  return { score, parts, label, trap };
}

export interface Disinflation { label: string; text: string; tone: 'ok' | 'wa' | 'er' | ''; cpiNow: number; cpiCh: number; unCh: number | null }

/**
 * Reżim dezinflacji (sugestia #230, odcinek „Corporate Defaults Just EXPLODED”): spadająca inflacja bywa dobra
 * (podażowa: tanieje energia i towary, praca trzyma się) albo zła (popytowa: gospodarka słabnie, rośnie bezrobocie).
 * 6-mies. zmiana CPI r/r i bezrobocia (albo zasiłków, gdy brak bezrobocia).
 */
export function disinflationRegime(get: (id: string) => Point[] | undefined): Disinflation | null {
  const cpi = yoySeries(get('CPIAUCSL') ?? []);
  if (cpi.length < 8) return null;
  const cpiNow = cpi[cpi.length - 1][1], cpiCh = cpiNow - cpi[cpi.length - 7][1];
  const un = get('UNRATE') ?? [];
  const unCh = un.length > 7 ? un[un.length - 1][1] - un[un.length - 7][1] : null;
  const cr = claimsRise(get('ICSA') ?? []);
  const claims = cr.length ? cr[cr.length - 1][1] : null;
  const weakJobs = (unCh != null && unCh >= 0.3) || (claims != null && claims >= 20);
  const base = { cpiNow, cpiCh, unCh };
  if (cpiCh <= -0.3 && weakJobs) return { ...base, label: 'Dezinflacja popytowa (zła)', tone: 'er', text: 'Inflacja spada, bo słabnie popyt: rośnie bezrobocie albo zasiłki. Taki spadek zwykle poprzedzał recesję i ucieczkę od ryzyka, zanim Fed zdążył pomóc.' };
  if (cpiCh <= -0.3) return { ...base, label: 'Dezinflacja podażowa (dobra)', tone: 'ok', text: 'Inflacja spada przy stabilnym rynku pracy: tanieje podaż (energia, towary). Daje Fedowi miejsce na obniżki bez recesji, co zwykle sprzyjało akcjom i BTC.' };
  if (cpiCh >= 0.3) return { ...base, label: weakJobs ? 'Stagflacja: inflacja rośnie, praca słabnie' : 'Inflacja przyspiesza', tone: weakJobs ? 'er' : 'wa', text: weakJobs ? 'Najgorsza mieszanka dla Fed: nie może ciąć, choć gospodarka słabnie (pułapka Fed).' : 'Inflacja rośnie: mniej miejsca na obniżki stóp, realne stopy i dolar mogą ciążyć ryzyku.' };
  return { ...base, label: 'Inflacja bez wyraźnego kierunku', tone: '', text: 'CPI r/r w 6 mies. zmienił się o mniej niż 0,3 pp: brak reżimu, decydują inne dane.' };
}
