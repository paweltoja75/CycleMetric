/**
 * Skarbce BTC spółek giełdowych (sugestie #241.2, #242.5; Saylor, ITC 2026): Strategy (MSTR) i suma wszystkich firm.
 * Źródło: CoinGecko /companies/public_treasury/bitcoin, darmowe i bez klucza. Tylko stan bieżący (bez historii),
 * więc tempo zakupów liczymy z naszych zapisów: każdy nowy odczyt dopisujemy do krótkiej historii w telefonie.
 */
import { fetchWithTimeout } from './dataClient';

export interface Treasury { at: number; strategy: number | null; companies: number | null; top: Array<{ name: string; btc: number }> }

const KEY = 'cm_treasury_v1';
const HIST = 'cm_treasury_hist_v1';
const TTL = 12 * 3600_000;

export function parseTreasury(j: unknown, at = Date.now()): Treasury | null {
  const o = j as { total_holdings?: number; companies?: Array<{ name?: string; symbol?: string; total_holdings?: number }> };
  if (!o || !Array.isArray(o.companies)) return null;
  const list = o.companies.filter((c) => typeof c.total_holdings === 'number').map((c) => ({ name: String(c.name ?? c.symbol ?? '?'), sym: String(c.symbol ?? ''), btc: c.total_holdings! }));
  const mstr = list.find((c) => /^MSTR/i.test(c.sym) || /strategy|microstrategy/i.test(c.name));
  return { at, strategy: mstr?.btc ?? null, companies: typeof o.total_holdings === 'number' ? o.total_holdings : null, top: list.slice(0, 5).map(({ name, btc }) => ({ name, btc })) };
}

export function cachedTreasury(): Treasury | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as Treasury | null; } catch { return null; }
}

/** Zapisane odczyty Strategy: [czas, BTC], najwyżej jeden na dzień, do 400 dni. */
export function treasuryHistory(): Array<[number, number]> {
  try { return (JSON.parse(localStorage.getItem(HIST) || '[]') as Array<[number, number]>).filter((x) => Array.isArray(x)); } catch { return []; }
}

function remember(t: Treasury): void {
  if (t.strategy == null) return;
  const h = treasuryHistory();
  const day = Math.floor(t.at / 86_400_000);
  const rest = h.filter(([x]) => Math.floor(x / 86_400_000) !== day && t.at - x < 400 * 86_400_000);
  try { localStorage.setItem(HIST, JSON.stringify([...rest, [t.at, t.strategy]])); } catch { /* brak miejsca */ }
}

let inflight: Promise<Treasury | null> | null = null;

export function loadTreasury(): Promise<Treasury | null> {
  const c = cachedTreasury();
  if (c && Date.now() - c.at < TTL) return Promise.resolve(c);
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const t = parseTreasury(await (await fetchWithTimeout('https://api.coingecko.com/api/v3/companies/public_treasury/bitcoin', 12000)).json());
      if (t) { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* brak miejsca */ } remember(t); return t; }
    } catch { /* CoinGecko milczy */ }
    return c;
  })().finally(() => { inflight = null; });
  return inflight;
}

/**
 * BTC w rękach rządów (sugestia #224.1): CoinGecko, darmowe i bez klucza. W USA to głównie monety zajęte przez
 * Departament Sprawiedliwości, więc spadek stanu oznacza sprzedaż albo zwrot, a wzrost nowe konfiskaty.
 */
export interface Governments { at: number; total: number; list: Array<{ name: string; btc: number }>; prev?: { at: number; total: number } }
const GOV = 'cm_gov_btc_v1';

export function parseGovernments(j: unknown, at = Date.now()): Governments | null {
  const o = j as { total_holdings?: number; governments?: Array<{ name?: string; country?: string; total_holdings?: number }> };
  if (!o || !Array.isArray(o.governments)) return null;
  const list = o.governments.filter((g) => (g.total_holdings ?? 0) > 0).map((g) => ({ name: String(g.name ?? g.country ?? '?'), btc: g.total_holdings! })).sort((a, b) => b.btc - a.btc);
  return list.length ? { at, total: o.total_holdings ?? list.reduce((a, g) => a + g.btc, 0), list: list.slice(0, 5) } : null;
}
export function cachedGovernments(): Governments | null {
  try { return JSON.parse(localStorage.getItem(GOV) || 'null') as Governments | null; } catch { return null; }
}
export async function loadGovernments(): Promise<Governments | null> {
  const c = cachedGovernments();
  if (c && Date.now() - c.at < TTL) return c;
  try {
    const g = parseGovernments(await (await fetchWithTimeout('https://api.coingecko.com/api/v3/governments/public_treasury/bitcoin', 12000)).json());
    if (!g) return c;
    // poprzedni odczyt trzymamy ok. miesiąca, żeby pokazać zmianę
    if (c) g.prev = c.prev && g.at - c.prev.at < 30 * 86_400_000 ? c.prev : { at: c.at, total: c.total };
    try { localStorage.setItem(GOV, JSON.stringify(g)); } catch { /* brak miejsca */ }
    return g;
  } catch { return c; }
}
