/**
 * On-chain i ETF z darmowego API BGeometrics (bitcoin-data.com), bez klucza.
 * Limit darmowy: 10 zapytań/godz. i 15/dzień, więc pobieramy 9 serii najwyżej raz na 20 godzin
 * i trzymamy je w cache. Darmowy plan obejmuje ostatnie 4 lata.
 */
import { fetchWithTimeout } from './dataClient';
import type { Point } from '../math/stats';
import { packPts, unpackPts } from './packPts';

export const ONCHAIN_SERIES: Array<{ id: string; name: string }> = [
  { id: 'mvrv-zscore', name: 'MVRV Z-Score' },
  { id: 'realized-price', name: 'Cena realizowana' },
  { id: 'sth-realized-price', name: 'Koszt krótkoterminowych holderów (STH)' },
  { id: 'lth-realized-price', name: 'Koszt długoterminowych holderów (LTH)' },
  { id: 'true-market-mean', name: 'True Market Mean (koszt aktywnych inwestorów)' },
  { id: 'nupl', name: 'NUPL' },
  { id: 'puell-multiple', name: 'Puell Multiple' },
  { id: 'etf-flow-btc', name: 'Przepływy ETF (BTC)' },
  { id: 'etf-btc-total', name: 'BTC w ETF-ach' },
];

export interface OnchainBundle {
  series: Record<string, Point[]>;
  fetchedAt: number;
  ok: boolean;
}

const KEY = 'cm_onchain_v1';
const MAX_AGE = 20 * 3600_000; // 9 serii × ok. 1 raz dziennie mieści się w darmowym limicie 15 zapytań

/** Odpowiedź API to lista obiektów {d, unixTs, <wartość>}; bierzemy pierwsze pole liczbowe poza datą. */
export function parseOnchain(raw: unknown): Point[] {
  const arr = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  const out: Point[] = [];
  for (const r of arr as Array<Record<string, unknown>>) {
    const t = r.unixTs != null ? Number(r.unixTs) * 1000 : Date.parse(String(r.d) + 'T00:00:00Z');
    const k = Object.keys(r).find((x) => x !== 'd' && x !== 'unixTs' && r[x] != null && Number.isFinite(Number(r[x])));
    if (!k || !Number.isFinite(t)) continue;
    out.push([t, Number(r[k])]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

export function cachedOnchain(): OnchainBundle | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const b = JSON.parse(raw) as OnchainBundle;
    return { ...b, series: Object.fromEntries(Object.entries(b.series).map(([k, p]) => [k, unpackPts(p)])), ok: false };
  } catch {
    return undefined;
  }
}

export async function loadOnchain(force = false): Promise<OnchainBundle | undefined> {
  const c = cachedOnchain();
  if (c && !force && Date.now() - c.fetchedAt < MAX_AGE) return { ...c, ok: true };
  const series: Record<string, Point[]> = { ...(c?.series ?? {}) };
  let got = 0;
  for (const s of ONCHAIN_SERIES) {
    try {
      const res = await fetchWithTimeout(`https://bitcoin-data.com/v1/${s.id}`, 15000);
      const pts = parseOnchain(await res.json());
      if (pts.length) { series[s.id] = pts; got++; }
    } catch {
      /* limit albo brak sieci: zostaje cache */
    }
  }
  if (!got) return c;
  const b: OnchainBundle = { series, fetchedAt: Date.now(), ok: true };
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...b, series: Object.fromEntries(Object.entries(series).map(([k, p]) => [k, packPts(p)])) }));
  } catch {
    /* brak miejsca */
  }
  return b;
}
