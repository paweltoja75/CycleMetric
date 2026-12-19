/**
 * Agregat rynku światowego (Saz, 19.12.2026): jedna linia „bliżej kryzysu czy dodruku i pompowania”
 * z danych całego rynku, a nie z krypto. Fed, ilość pieniądza, giełda tradycyjna i jej wycena,
 * kredyt i stres finansowy, gospodarka, inflacja. Kryptowaluty celowo nie wchodzą: linia ma
 * pokazywać tło, z którym potem porównujemy BTC.
 *
 * Każdy składnik to percentyl w czasie (tylko z danych znanych tamtego dnia), obrócony tak, żeby
 * 1 = dodruk i pompowanie, 0 = kryzys. Filar = średnia składników, linia = średnia filarów (min. 3).
 */
import { smaDistance, yoyDiff } from './compass';
import { netLiquidity } from './liquidity';
import { derived } from './macroStress';
import { expandingPercentile, meanOn, sampleOn, timeGrid } from './marketAggregate';
import { valueAt, type Point } from './stats';

const DAY = 86_400_000;

export type WorldId = 'money' | 'fed' | 'stocks' | 'credit' | 'econ' | 'infl';
export interface WorldPart { id: string; name: string; up: boolean }
export interface WorldDef { id: WorldId; name: string; short: string; note: string; nav: Record<string, unknown>; parts: WorldPart[] }

/** `up: true` = wysoka wartość pcha linię w górę (dodruk, pompowanie); `false` = w dół (kryzys). */
export const WORLD: WorldDef[] = [
  {
    id: 'money', name: 'Dodruk i ilość pieniądza', short: 'dodruk', nav: { page: 'analiza', feat: 'liquidity' },
    note: 'Płynność netto Fed (z EBC i BoJ, gdy są) i podaż pieniądza M2, zmiana r/r. Rośnie = drukują.',
    parts: [{ id: 'LIQ_YOY', name: 'Płynność netto r/r', up: true }, { id: 'M2_YOY', name: 'M2 r/r', up: true }],
  },
  {
    id: 'fed', name: 'Fed, stopy i dolar', short: 'Fed i dolar', nav: { page: 'analiza', feat: 'liquidity' },
    note: 'Stopa Fed ponad neutralną, realna rentowność 10Y i siła dolara. Wysoko = pieniądz drogi, bliżej kryzysu.',
    parts: [{ id: 'FED_NEUTRAL', name: 'Fed ponad neutralną', up: false }, { id: 'DFII10', name: 'Realna 10Y', up: false }, { id: 'DTWEXBGS', name: 'Dolar', up: false }],
  },
  {
    id: 'stocks', name: 'Giełda i jej wycena', short: 'giełda', nav: { page: 'analiza', feat: 'stress' },
    note: 'S&P 500 i Nasdaq względem średniej rocznej oraz wycena akcji do PKB (wskaźnik Buffetta). Wysoko = rynek napompowany.',
    parts: [{ id: 'SPX_1Y', name: 'S&P 500 vs średnia roczna', up: true }, { id: 'NDQ_1Y', name: 'Nasdaq vs średnia roczna', up: true }, { id: 'BUFFETT', name: 'Wskaźnik Buffetta', up: true }],
  },
  {
    id: 'credit', name: 'Kredyt i stres finansowy', short: 'stres finansowy', nav: { page: 'analiza', feat: 'stress' },
    note: 'NFCI, stres St. Louis Fed, spready obligacji HY i CCC. Rosną przed kryzysami i w ich trakcie.',
    parts: [{ id: 'NFCI', name: 'NFCI', up: false }, { id: 'STLFSI4', name: 'Stres St. Louis', up: false }, { id: 'BAMLH0A0HYM2', name: 'Spread HY', up: false }, { id: 'BAMLH0A3HYC', name: 'Spread CCC', up: false }],
  },
  {
    id: 'econ', name: 'Gospodarka', short: 'gospodarka', nav: { page: 'analiza', feat: 'business' },
    note: 'Reguła Sahm, bezrobocie, wnioski o zasiłek, banki zaostrzające kredyt, nastroje konsumentów.',
    parts: [{ id: 'SAHMREALTIME', name: 'Reguła Sahm', up: false }, { id: 'UNRATE', name: 'Bezrobocie', up: false }, { id: 'ICSA', name: 'Wnioski o zasiłek', up: false }, { id: 'DRTSCILM', name: 'Banki zaostrzają kredyt', up: false }, { id: 'UMCSENT', name: 'Nastroje konsumentów', up: true }],
  },
  {
    id: 'infl', name: 'Inflacja', short: 'inflacja', nav: { page: 'analiza', feat: 'calendar' },
    note: 'Inflacja CPI r/r i oczekiwana inflacja 10 lat. Wysoka = skutek dodruku i przegrzania.',
    parts: [{ id: 'CPI_YOY', name: 'CPI r/r', up: true }, { id: 'T10YIE', name: 'Oczekiwana inflacja', up: true }],
  },
];

type Get = (id: string) => Point[] | undefined;

/** Zmiana r/r w procentach. */
export function yoyPct(s: Point[]): Point[] {
  const out: Point[] = [];
  if (!s.length) return out;
  for (const [t, v] of s) {
    if (s[0][0] > t - 360 * DAY) continue;
    const prev = valueAt(s, t - 365 * DAY);
    if (prev) out.push([t, (v / prev - 1) * 100]);
  }
  return out;
}

/** Surowa seria składnika (przed percentylem). `global` = płynność Fed + EBC + BoJ, jeśli jest. */
export function rawPart(id: string, get: Get, global: Point[] = []): Point[] {
  const g = (k: string): Point[] => get(k) ?? [];
  switch (id) {
    case 'LIQ_YOY': return yoyDiff(global.length > 104 ? global : netLiquidity(g('WALCL'), g('WTREGEN'), g('RRPONTSYD')));
    case 'M2_YOY': return yoyPct(g('M2SL'));
    case 'CPI_YOY': return yoyPct(g('CPIAUCSL'));
    case 'SPX_1Y': return smaDistance(g('SP500'), 365);
    case 'NDQ_1Y': return smaDistance(g('NASDAQCOM'), 365);
    default: return derived(id, get) ?? [];
  }
}

export interface WorldHistory { parts: Partial<Record<WorldId, Point[]>>; line: Point[] }

/** Historia filarów i linii na siatce `grid` (co tydzień). */
export function worldHistory(get: Get, grid: number[], global: Point[] = [], from = Date.UTC(1990, 0, 1)): WorldHistory {
  const end = grid[grid.length - 1] ?? Date.now();
  const longGrid = timeGrid(from, end, 7);
  const parts: Partial<Record<WorldId, Point[]>> = {};
  for (const w of WORLD) {
    const comps = w.parts.map((p) => {
      const raw = rawPart(p.id, get, global);
      return raw.length >= 20 ? expandingPercentile(sampleOn(raw, longGrid, 120 * DAY), p.up, 52) : [];
    }).filter((s) => s.length);
    const s = meanOn(comps, grid, 1, 120 * DAY);
    if (s.length) parts[w.id] = s;
  }
  const line = meanOn(Object.values(parts), grid, 3, 120 * DAY);
  return { parts, line };
}

/** Bieżący odczyt każdego filaru (ostatni punkt historii). */
export function worldNow(h: WorldHistory): Partial<Record<WorldId, number | null>> {
  const out: Partial<Record<WorldId, number | null>> = {};
  for (const w of WORLD) { const s = h.parts[w.id]; out[w.id] = s?.length ? s[s.length - 1][1] : null; }
  return out;
}
