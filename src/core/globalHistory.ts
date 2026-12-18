/**
 * Historia dominacji i kapitalizacji rynku krypto (BTC.D, ETH.D, USDT.D, TOTAL, TOTAL2, TOTAL3).
 *
 * Źródło: publiczne, bezkluczowe data-api CoinMarketCap (to samo, z którego korzysta ich strona):
 * - /global-metrics/quotes/historical: dziennie od 29.04.2013 (całkowita kapitalizacja, dominacja BTC i ETH),
 *   do 2200 dni na zapytanie,
 * - /cryptocurrency/historical?id=825: kapitalizacja USDT (od 2015), do ~730 dni dziennie na zapytanie,
 * - /global-metrics/quotes/latest i /cryptocurrency/quote/latest: odczyt bieżący (dzisiejszy punkt).
 * API jest nieoficjalne: gdy przestanie działać, aplikacja wraca do CoinGecko /global (tylko bieżący odczyt).
 * Pierwsze pobranie to kilka zapytań; potem dociągamy tylko ostatnie ~40 dni.
 */
import type { Kline } from './dataClient';
import { fetchWithTimeout } from './dataClient';

const CMC = 'https://api.coinmarketcap.com/data-api/v3';
const KEY = 'cm_glob_cmc_v1';
const DAY = 86_400_000;
const START = Date.UTC(2013, 3, 28);
const USDT_START = Date.UTC(2015, 1, 25);
const TTL = 3 * 3600_000;

/** [dzień UTC ms, kapitalizacja całkowita USD, dominacja BTC %, dominacja ETH %, kapitalizacja USDT USD (0 = brak)] */
export type GlobalRow = [number, number, number, number, number];

export const GLOBAL_IDS = ['BTC.D', 'ETH.D', 'USDT.D', 'TOTAL', 'TOTAL2', 'TOTAL3'] as const;

const dayOf = (t: number): number => Math.floor(t / DAY) * DAY;

/** Wartość wskaźnika z wiersza. Kapitalizacje w mld USD, dominacje w %. NaN = brak danych. */
export function rowValue(id: string, r: GlobalRow): number {
  const [, total, btc, eth, usdt] = r;
  switch (id) {
    case 'BTC.D': return btc;
    case 'ETH.D': return eth;
    case 'USDT.D': return usdt > 0 && total > 0 ? (usdt / total) * 100 : NaN;
    case 'TOTAL': return total / 1e9;
    case 'TOTAL2': return (total * (1 - btc / 100)) / 1e9;
    case 'TOTAL3': return (total * (1 - (btc + eth) / 100)) / 1e9;
    default: return NaN;
  }
}

/** Odpowiedź /global-metrics/quotes/historical → [dzień, total, btc%, eth%]. */
export function parseCmcGlobal(j: unknown): Array<[number, number, number, number]> {
  const q = (j as { data?: { quotes?: unknown[] } })?.data?.quotes;
  if (!Array.isArray(q)) return [];
  const out: Array<[number, number, number, number]> = [];
  for (const x of q as Array<{ timestamp?: string; btcDominance?: number; ethDominance?: number; quote?: Array<{ totalMarketCap?: number }> }>) {
    const t = Date.parse(x.timestamp ?? '');
    const total = Number(x.quote?.[0]?.totalMarketCap);
    const btc = Number(x.btcDominance);
    if (!Number.isFinite(t) || !(total > 0) || !Number.isFinite(btc)) continue;
    out.push([dayOf(t), total, btc, Number(x.ethDominance ?? 0)]);
  }
  return out;
}

/** Odpowiedź /cryptocurrency/historical → [dzień, kapitalizacja]. */
export function parseCmcCoin(j: unknown): Array<[number, number]> {
  const q = (j as { data?: { quotes?: unknown[] } })?.data?.quotes;
  if (!Array.isArray(q)) return [];
  const out: Array<[number, number]> = [];
  for (const x of q as Array<{ timeOpen?: string; quote?: { marketCap?: number } }>) {
    const t = Date.parse(x.timeOpen ?? '');
    const m = Number(x.quote?.marketCap);
    if (Number.isFinite(t) && m > 0) out.push([dayOf(t), m]);
  }
  return out;
}

/**
 * Łączy stare wiersze z nowymi (nowe wygrywają) i dopisuje USDT: ostatnia znana kapitalizacja
 * z najwyżej 10 dni wstecz (starsze zapytania CMC zwracają co kilka dni).
 */
export function mergeRows(old: GlobalRow[], glob: Array<[number, number, number, number]>, usdt: Array<[number, number]>): GlobalRow[] {
  const map = new Map<number, GlobalRow>(old.map((r) => [r[0], [...r] as GlobalRow]));
  const us = [...usdt].sort((a, b) => a[0] - b[0]);
  for (const [d, total, btc, eth] of glob) map.set(d, [d, total, btc, eth, map.get(d)?.[4] ?? 0]);
  const rows = [...map.values()].sort((a, b) => a[0] - b[0]);
  if (us.length) {
    let i = -1;
    for (const r of rows) {
      while (i + 1 < us.length && us[i + 1][0] <= r[0]) i++;
      if (i >= 0 && r[0] - us[i][0] <= 10 * DAY && r[0] >= us[0][0]) r[4] = us[i][1];
    }
  }
  return rows;
}

/** Przedziały [od, do] w sekundach, po `days` dni. */
export function chunks(from: number, to: number, days: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let a = from; a < to; a += days * DAY) out.push([Math.floor(a / 1000), Math.floor(Math.min(to, a + days * DAY) / 1000)]);
  return out;
}

interface Cache { at: number; rows: GlobalRow[] }

const readCache = (): Cache | null => {
  try {
    const v = localStorage.getItem(KEY);
    return v ? (JSON.parse(v) as Cache) : null;
  } catch {
    return null;
  }
};

export const cachedGlobalRows = (): GlobalRow[] => readCache()?.rows ?? [];

const getJson = async (url: string): Promise<unknown> => (await fetchWithTimeout(url, 20000)).json();

async function latestRow(): Promise<GlobalRow | null> {
  const [g, u] = await Promise.all([
    getJson(`${CMC}/global-metrics/quotes/latest`),
    getJson(`${CMC}/cryptocurrency/quote/latest?id=825`).catch(() => null),
  ]);
  const d = (g as { data?: { btcDominance?: number; ethDominance?: number; quotes?: Array<{ totalMarketCap?: number }> } })?.data;
  const total = Number(d?.quotes?.[0]?.totalMarketCap);
  const btc = Number(d?.btcDominance);
  if (!(total > 0) || !Number.isFinite(btc)) return null;
  const um = Number((u as { data?: Array<{ quotes?: Array<{ marketCap?: number }> }> } | null)?.data?.[0]?.quotes?.[0]?.marketCap);
  return [dayOf(Date.now()), total, btc, Number(d?.ethDominance ?? 0), um > 0 ? um : 0];
}

let loading: Promise<GlobalRow[]> | null = null;

/** Pełna historia dzienna (z cache, gdy świeża). Przy błędzie sieci zwraca to, co jest w pamięci. */
export function loadGlobalRows(): Promise<GlobalRow[]> {
  const c = readCache();
  if (c?.rows.length && Date.now() - c.at < TTL) return Promise.resolve(c.rows);
  if (loading) return loading;
  loading = (async () => {
    const now = Date.now();
    const old = c?.rows ?? [];
    const from = old.length ? old[old.length - 1][0] - 40 * DAY : START;
    const [glob, usdt] = await Promise.all([
      Promise.all(chunks(from, now, 2000).map(([a, b]) => getJson(`${CMC}/global-metrics/quotes/historical?format=chart&interval=1d&timeStart=${a}&timeEnd=${b}`).then(parseCmcGlobal))),
      Promise.all(
        chunks(Math.max(from, USDT_START), now, 700).map(([a, b]) =>
          getJson(`${CMC}/cryptocurrency/historical?id=825&convertId=2781&interval=1d&timeStart=${a}&timeEnd=${b}`).then(parseCmcCoin).catch(() => []),
        ),
      ),
    ]);
    const g = glob.flat();
    if (!g.length) throw new Error('CoinMarketCap: brak danych');
    let rows = mergeRows(old, g, usdt.flat());
    const live = await latestRow().catch(() => null);
    if (live) rows = mergeRows(rows, [[live[0], live[1], live[2], live[3]]], live[4] ? [[live[0], live[4]]] : []);
    try {
      localStorage.setItem(KEY, JSON.stringify({ at: now, rows }));
    } catch {
      /* brak miejsca */
    }
    return rows;
  })()
    .catch(() => c?.rows ?? [])
    .finally(() => (loading = null));
  return loading;
}

/** Seria wskaźnika jako płaskie świece dzienne (CMC podaje jeden odczyt na dzień). */
export function globalSeries(id: string, rows: GlobalRow[] = cachedGlobalRows()): Kline[] {
  const out: Kline[] = [];
  for (const r of rows) {
    const v = rowValue(id, r);
    if (Number.isFinite(v)) out.push([r[0], v, v, v, v, 0]);
  }
  return out;
}
