/**
 * Notowania spoza FRED (sugestie #183, #188, #196, #193): SOXX (półprzewodniki), VNQ (REIT, nieruchomości),
 * od 21.12.2026 też indeks dolara DXY, MSTR, SPY i GLD.
 * Źródło: publiczny wykres Yahoo Finance (v8/chart), bez klucza. Zapas: CSV ze Stooq.
 * Dzienne zamknięcia z 10 lat, cache 12 h, żeby nie pytać przy każdym otwarciu.
 */
import { fetchWithTimeout } from './dataClient';
import type { Point } from '../math/stats';
import { packPts, unpackPts } from './packPts';

export const EQUITIES = {
  SOXX: 'Półprzewodniki (SOXX)', VNQ: 'Nieruchomości REIT (VNQ)',
  // sugestie 21.12.2026: indeks dolara DXY (#240, #241, #236), zmienność MSTR/SPY/GLD (#223)
  DXY: 'Indeks dolara (DXY)', MSTR: 'Strategy (MSTR)', SPY: 'S&P 500 (SPY)', GLD: 'Złoto (GLD)',
  // sugestie 22.12.2026: S&P 500 z dywidendami (#253.4), wieloletnie historie spółek i powrót do szczytu (#251.6)
  SPXTR: 'S&P 500 z dywidendami', AAPL: 'Apple', MSFT: 'Microsoft', IBM: 'IBM',
  // sugestie 2.01.2027: energetyka (#329.2), Caterpillar (#325.8), kredyt prywatny i banki (#340), S&P 500 od 1927 r. (#325.6)
  XLE: 'Spółki energetyczne (XLE)', CAT: 'Caterpillar (CAT)', FLBL: 'Pożyczki lewarowane (FLBL)', SHV: 'Bony skarbowe (SHV)', BIZD: 'Spółki BDC (BIZD)', BKX: 'Banki USA (KBW)', SPX: 'S&P 500 od 1927',
} as const;
export type EquityId = keyof typeof EQUITIES;

/** Symbol w Yahoo i w Stooq oraz zakres historii (DXY od 1971 r. do cyklu prezydenckiego). */
const SYM: Partial<Record<EquityId, { y: string; s: string; range: string; raw?: boolean; /** początek w sekundach, gdy potrzebna historia sprzed 1970 r. */ from?: number }>> = {
  DXY: { y: 'DX-Y.NYB', s: 'dx.f', range: 'max' },
  // bez zapasu w Stooq: gdy Yahoo milczy, karta bierze SPY (też z dywidendami)
  SPXTR: { y: '^SP500TR', s: '', range: 'max' },
  // raw = cena bez dywidend, bo liczymy powrót kursu do dawnego szczytu
  AAPL: { y: 'AAPL', s: 'aapl.us', range: 'max', raw: true },
  MSFT: { y: 'MSFT', s: 'msft.us', range: 'max', raw: true },
  IBM: { y: 'IBM', s: 'ibm.us', range: 'max', raw: true },
  // bez dywidend, bo liczy się kurs: pożyczki i BDC wypłacają wysokie dywidendy, które zakryłyby spadek wyceny
  FLBL: { y: 'FLBL', s: 'flbl.us', range: '10y', raw: true },
  SHV: { y: 'SHV', s: 'shv.us', range: '10y', raw: true },
  BIZD: { y: 'BIZD', s: 'bizd.us', range: '10y', raw: true },
  BKX: { y: '^BKX', s: '', range: '10y', raw: true },
  SPX: { y: '^GSPC', s: '^spx', range: 'max', raw: true, from: -1_325_583_000 },
};
const yahooSym = (id: EquityId): string => SYM[id]?.y ?? id;
const stooqSym = (id: EquityId): string => SYM[id]?.s ?? id.toLowerCase() + '.us';

/** Przy `range=max` Yahoo samo przechodzi na świece miesięczne, więc całą historię dzienną bierzemy przez daty. */
export const yahooSpan = (id: EquityId, now = Date.now()): string => (SYM[id]?.range === 'max' ? `period1=${SYM[id]?.from ?? 0}&period2=${Math.floor(now / 1000)}` : 'range=10y');

const KEY = 'cm_eq_';
const TTL = 12 * 3600_000;

interface Cached { at: number; pts: Point[] }

export function parseYahoo(j: unknown, raw = false): Point[] {
  const r = (j as { chart?: { result?: Array<{ timestamp?: number[]; indicators?: { quote?: Array<{ close?: Array<number | null> }>; adjclose?: Array<{ adjclose?: Array<number | null> }> } }> } })?.chart?.result?.[0];
  const ts = r?.timestamp ?? [];
  const cl = (raw ? undefined : r?.indicators?.adjclose?.[0]?.adjclose) ?? r?.indicators?.quote?.[0]?.close ?? [];
  const out: Point[] = [];
  for (let i = 0; i < ts.length; i++) { const v = cl[i]; if (v != null && Number.isFinite(v)) out.push([ts[i] * 1000, v]); }
  return out;
}

export function parseStooq(text: string): Point[] {
  const out: Point[] = [];
  for (const line of text.trim().split(/\r?\n/).slice(1)) {
    const c = line.split(',');
    const t = Date.parse(c[0] + 'T00:00:00Z'), v = Number(c[4]);
    if (Number.isFinite(t) && Number.isFinite(v)) out.push([t, v]);
  }
  return out;
}

/** Długa historia: starsze niż 3 lata co 5. sesja (ok. tydzień), żeby cache był lekki. */
export function thinOld(pts: Point[], keepMs = 3 * 365 * 86_400_000): Point[] {
  if (!pts.length) return pts;
  const cut = pts[pts.length - 1][0] - keepMs;
  return pts.filter((p, i) => p[0] >= cut || i % 5 === 0);
}

function readEq(id: EquityId): Cached | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY + id) || 'null') as Cached | null;
    return c ? { at: c.at, pts: unpackPts(c.pts) } : null;
  } catch { return null; }
}

export function cachedEquity(id: EquityId): Point[] {
  return readEq(id)?.pts ?? mem.get(id) ?? [];
}

/** Ostatnio pobrane serie w pamięci: karta działa także wtedy, gdy w telefonie brakuje miejsca na zapis. */
const mem = new Map<EquityId, Point[]>();

const inflight = new Map<EquityId, Promise<Point[]>>();

export function loadEquity(id: EquityId): Promise<Point[]> {
  const c = readEq(id);
  if (c && Date.now() - c.at < TTL && c.pts.length) return Promise.resolve(c.pts);
  if (inflight.has(id)) return inflight.get(id)!;
  const p = (async () => {
    let pts: Point[] = [];
    try {
      pts = parseYahoo(await (await fetchWithTimeout(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym(id))}?${yahooSpan(id)}&interval=1d`, 12000)).json(), SYM[id]?.raw);
    } catch { /* zapas niżej */ }
    if (pts.length < 100 && stooqSym(id)) {
      try { pts = parseStooq(await (await fetchWithTimeout(`https://stooq.com/q/d/l/?s=${stooqSym(id)}&i=d`, 12000)).text()); } catch { /* oba źródła milczą */ }
    }
    if (SYM[id]?.range === 'max') pts = thinOld(pts, SYM[id]?.raw ? 365 * 86_400_000 : undefined);
    if (pts.length >= 100) {
      pts = pts.map(([t, v]) => [t, +v.toPrecision(6)] as Point);
      mem.set(id, pts);
      try { localStorage.setItem(KEY + id, JSON.stringify({ at: Date.now(), pts: packPts(pts) })); } catch { /* brak miejsca */ }
      return pts;
    }
    return c?.pts ?? [];
  })().finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}
