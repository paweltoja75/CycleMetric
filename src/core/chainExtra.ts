/**
 * Dodatkowe darmowe dane bez klucza:
 * - historia hashrate z mempool.space (/api/v1/mining/hashrate/3y) → Hash Ribbons,
 * - podaż stablecoinów z DefiLlama (stablecoins.llama.fi/stablecoincharts/all) → „sucha amunicja” rynku krypto.
 * Cache 12 h, przy błędzie zostaje ostatni zapis.
 */
import type { Point } from '../math/stats';
import { fetchWithTimeout } from './dataClient';
import { loadOnchain } from './cvddData';

export interface Cached { at: number; pts: Point[] }

export function parseHashrate(j: unknown): Point[] {
  const h = (j as { hashrates?: Array<{ timestamp: number; avgHashrate: number }> })?.hashrates ?? [];
  return h.map((x) => [Number(x.timestamp) * 1000, Number(x.avgHashrate) / 1e18] as Point).filter((p) => p[0] > 0 && p[1] > 0);
}

export function parseStables(j: unknown): Point[] {
  const a = Array.isArray(j) ? (j as Array<{ date: string | number; totalCirculatingUSD?: { peggedUSD?: number }; totalCirculating?: { peggedUSD?: number } }>) : [];
  return a
    .map((x) => [Number(x.date) * 1000, Number(x.totalCirculatingUSD?.peggedUSD ?? x.totalCirculating?.peggedUSD) / 1e9] as Point)
    .filter((p) => p[0] > 0 && p[1] > 0);
}

function cached(key: string): Cached | null {
  try {
    const r = localStorage.getItem(key);
    return r ? (JSON.parse(r) as Cached) : null;
  } catch {
    return null;
  }
}

async function load(key: string, url: string, parse: (j: unknown) => Point[]): Promise<Cached | null> {
  const c = cached(key);
  if (c && Date.now() - c.at < 12 * 3600_000) return c;
  try {
    const j = await (await fetchWithTimeout(url, 15000)).json();
    const pts = parse(j);
    if (!pts.length) return c;
    const d = { at: Date.now(), pts };
    try {
      localStorage.setItem(key, JSON.stringify(d));
    } catch {
      /* brak miejsca */
    }
    return d;
  } catch {
    return c;
  }
}

/** Trudność wydobycia z tej samej odpowiedzi (sugestie #333.1, #339), w bilionach (T). Jeden punkt = jedna korekta. */
export function parseDifficulty(j: unknown): Point[] {
  const d = (j as { difficulty?: Array<{ time?: number; difficulty?: number }> })?.difficulty ?? [];
  return d.map((x) => [Number(x.time) * 1000, Number(x.difficulty) / 1e12] as Point).filter((p) => p[0] > 0 && p[1] > 0);
}
const DIFF_KEY = 'cm_diff_v1';
export const loadHashrate = (): Promise<Cached | null> => load('cm_hash_v1', 'https://mempool.space/api/v1/mining/hashrate/3y', (j) => {
  const d = parseDifficulty(j);
  if (d.length) try { localStorage.setItem(DIFF_KEY, JSON.stringify({ at: Date.now(), pts: d })); } catch { /* brak miejsca */ }
  return parseHashrate(j);
});
export const cachedDifficulty = (): Cached | null => cached(DIFF_KEY);
export const loadStables = (): Promise<Cached | null> => load('cm_stab_v1', 'https://stablecoins.llama.fi/stablecoincharts/all', parseStables);
export const cachedHashrate = (): Cached | null => cached('cm_hash_v1');
export const cachedStables = (): Cached | null => cached('cm_stab_v1');

/** BTC na giełdach (CoinMetrics Community, adresy znanych giełd), co 7. dzień od 2012 r. Sieć powiązań, 27.12.2026. */
export const EXBAL_URL = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=SplyExNtv&frequency=1d&start_time=2012-01-01&page_size=10000';
export function parseExBal(j: unknown): Point[] {
  const rows = (j as { data?: Array<{ time?: string; SplyExNtv?: string | null }> })?.data;
  if (!Array.isArray(rows)) return [];
  const p = rows.map((r) => [Date.parse(r.time ?? ''), Math.round(Number(r.SplyExNtv))] as Point).filter((x) => Number.isFinite(x[0]) && x[1] > 0);
  // od końca, żeby ostatni odczyt zawsze został
  return p.filter((_, i) => (p.length - 1 - i) % 7 === 0);
}
export const loadExBal = (): Promise<Cached | null> => load('cm_exbal_v1', EXBAL_URL, parseExBal);
export const cachedExBal = (): Cached | null => cached('cm_exbal_v1');

// ------------------------------------------------- CVDD i CBBI bez klucza (19.12.2026)

/**
 * CVDD od autora wskaźnika: Willy Woo publikuje dane wykresu „Bitcoin price models” w otwartym
 * pliku JSON (woocharts.com). Ten sam plik czyta otwarty kod CBBI (metryka Woobull), więc to
 * sprawdzone, darmowe źródło gotowego CVDD zamiast płatnego Bitbo.
 */
export const WOO_URL = 'https://woocharts.com/bitcoin-price-models/data/chart.json';
/** CBBI (ColinTalksCrypto Bitcoin Bull Run Index): publiczny plik z pełną historią, ten sam, z którego korzysta strona CBBI. */
export const CBBI_URL = 'https://colintalkscrypto.com/cbbi/data/latest.json';

export function parseWooCvdd(j: unknown): Point[] {
  const s = (j as { cvdd?: { x?: unknown[]; y?: unknown[] } })?.cvdd;
  if (!s || !Array.isArray(s.x) || !Array.isArray(s.y)) return [];
  const out: Point[] = [];
  for (let k = 0; k < s.x.length; k++) {
    const t = Number(s.x[k]), v = Number(s.y[k]);
    if (t > 0 && v > 0 && Number.isFinite(t) && Number.isFinite(v)) out.push([t, v]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Składniki CBBI (nazwy kluczy w pliku → opis po polsku). Wartości 0–1, im wyżej, tym bliżej szczytu. */
export const CBBI_PARTS: Array<[string, string]> = [
  ['PiCycle', 'Pi Cycle Top'], ['RUPL', 'RUPL/NUPL'], ['RHODL', 'RHODL'], ['Puell', 'Puell'], ['2YMA', '2-letnia średnia ×5'],
  ['Trolololo', 'Trolololo (tęcza)'], ['MVRV', 'MVRV Z'], ['ReserveRisk', 'Reserve Risk'], ['Woobull', 'Woobull: Top Cap vs CVDD'],
];

function series(o: unknown, mult: number): Point[] {
  if (!o || typeof o !== 'object') return [];
  return Object.entries(o as Record<string, unknown>)
    .map(([k, v]) => [Number(k) * 1000, Number(v) * mult] as Point)
    .filter((p) => p[0] > 0 && Number.isFinite(p[1]))
    .sort((a, b) => a[0] - b[0]);
}

/** CBBI 0–100 (Confidence × 100) z pliku latest.json. */
export const parseCbbi = (j: unknown): Point[] => series((j as { Confidence?: unknown })?.Confidence, 100);

/** Ostatnie wartości składników CBBI (0–100). */
export function parseCbbiParts(j: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k] of CBBI_PARTS) {
    const s = series((j as Record<string, unknown>)?.[k], 100);
    if (s.length) out[k] = s[s.length - 1][1];
  }
  return out;
}

const CBBI_PARTS_KEY = 'cm_cbbi_parts_v1';
export const loadWooCvdd = (): Promise<Cached | null> => load('cm_woocvdd_v1', WOO_URL, parseWooCvdd);
export const loadCbbi = (): Promise<Cached | null> =>
  load('cm_cbbi_v1', CBBI_URL, (j) => {
    try {
      localStorage.setItem(CBBI_PARTS_KEY, JSON.stringify(parseCbbiParts(j)));
    } catch {
      /* brak miejsca */
    }
    return parseCbbi(j);
  });
export const cachedWooCvdd = (): Cached | null => cached('cm_woocvdd_v1');
export const cachedCbbi = (): Cached | null => cached('cm_cbbi_v1');
export function cachedCbbiParts(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(CBBI_PARTS_KEY) || '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

let topsAsked = 0;
/** Pobiera CVDD i CBBI (najwyżej raz na 30 min w sesji); `true`, gdy coś przyszło. */
export async function loadCycleGauges(): Promise<boolean> {
  if (Date.now() - topsAsked < 30 * 60_000) return false;
  topsAsked = Date.now();
  const [a, b] = await Promise.all([loadWooCvdd(), loadCbbi()]);
  // bez danych Woo: zapas z CoinMetrics (realized cap), z którego liczymy przybliżone CVDD
  const rc = a?.pts.length ? null : await loadOnchain().catch(() => null);
  return !!(a?.pts.length || b?.pts.length || rc?.rcap.length);
}
