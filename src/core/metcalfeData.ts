/**
 * Aktywne adresy, kapitalizacja i podaż BTC z darmowego API CoinMetrics Community (bez klucza),
 * do modelu Metcalfe'a (sugestia #151). Cache 24 h, bo seria zmienia się raz na dobę.
 */
import { fetchWithTimeout } from './dataClient';
import type { MetcalfeRow } from '../math/cycleMetrics';

const KEY = 'cm_metcalfe_v1';
const TTL = 24 * 3600_000;
const URL = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=AdrActCnt,CapMrktCurUSD,SplyCur&frequency=1d&start_time=2012-01-01&page_size=10000';

export function parseMetcalfe(json: unknown): MetcalfeRow[] {
  const rows = (json as { data?: Array<Record<string, string>> })?.data;
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => ({ t: Date.parse(r.time), aa: Number(r.AdrActCnt), mcap: Number(r.CapMrktCurUSD), supply: Number(r.SplyCur) }))
    .filter((r) => Number.isFinite(r.t) && r.aa > 0 && r.mcap > 0 && r.supply > 0);
}

/** Zapisujemy co 7. dzień (i ostatni), żeby nie zapchać pamięci telefonu. Dopasowanie na tygodniach daje ten sam wynik. */
function thin(rows: MetcalfeRow[]): MetcalfeRow[] {
  return rows.filter((_, i) => i % 7 === 0 || i === rows.length - 1);
}

export function cachedMetcalfe(): MetcalfeRow[] {
  try { return (JSON.parse(localStorage.getItem(KEY) || 'null') as { rows: MetcalfeRow[] } | null)?.rows ?? []; } catch { return []; }
}

export async function loadMetcalfe(): Promise<MetcalfeRow[]> {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null') as { at: number; rows: MetcalfeRow[] } | null;
    if (c && Date.now() - c.at < TTL) return c.rows;
  } catch { /* brak */ }
  try {
    const rows = parseMetcalfe(await (await fetchWithTimeout(URL, 15000)).json());
    if (rows.length < 100) return cachedMetcalfe();
    // pełne dzienne dane do dopasowania średniej 30-dniowej trzymamy tylko w pamięci; zapis jest odchudzony
    try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), rows: thin(rows) })); } catch { /* brak miejsca */ }
    return rows;
  } catch {
    return cachedMetcalfe();
  }
}
