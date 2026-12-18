/**
 * Aktywa do wyboru na Starcie („Główne aktywo”): najczęściej obserwowane tickery,
 * wszystkie z darmowych źródeł bez klucza.
 * - pary krypto i złoto: Binance (jak w Chart Lab),
 * - indeksy i ropa: FRED (dzienne zamknięcia sesji),
 * - dominacje i kapitalizacje (BTC.D, ETH.D, USDT.D, TOTAL, TOTAL3): historia dzienna od 2013
 *   z bezkluczowego data-api CoinMarketCap (globalHistory.ts). Gdy CMC nie odpowiada, zapasowo
 *   CoinGecko /global: tylko bieżący odczyt, zapisywany raz dziennie. Nie dorysowujemy niczego.
 */
import type { Kline } from './dataClient';
import { fetchWithTimeout } from './dataClient';
import { loadSynthetic } from './synthetic';
import { cachedGlobalRows, globalSeries, loadGlobalRows, rowValue } from './globalHistory';

export type StartKind = 'pair' | 'fred' | 'global';
export interface StartAsset { id: string; label: string; kind: StartKind; dec: number; unit: string }

export const START_ASSETS: StartAsset[] = [
  { id: 'BTC/USD', label: 'Bitcoin / dolar', kind: 'pair', dec: 0, unit: '' },
  { id: 'BTC/XAU', label: 'Bitcoin / złoto (uncje)', kind: 'pair', dec: 2, unit: ' oz' },
  { id: 'ETH/USD', label: 'Ethereum / dolar', kind: 'pair', dec: 0, unit: '' },
  { id: 'ETH/BTC', label: 'Ethereum / Bitcoin', kind: 'pair', dec: 5, unit: ' BTC' },
  { id: 'SOL/USD', label: 'Solana / dolar', kind: 'pair', dec: 2, unit: '' },
  { id: 'XAU/USD', label: 'Złoto (PAXG)', kind: 'pair', dec: 0, unit: '' },
  { id: 'BTC.D', label: 'Dominacja BTC, %', kind: 'global', dec: 2, unit: '%' },
  { id: 'ETH.D', label: 'Dominacja ETH, %', kind: 'global', dec: 2, unit: '%' },
  { id: 'USDT.D', label: 'Dominacja USDT, %', kind: 'global', dec: 2, unit: '%' },
  { id: 'TOTAL', label: 'Kapitalizacja krypto, mld USD', kind: 'global', dec: 0, unit: ' mld' },
  { id: 'TOTAL3', label: 'Krypto bez BTC i ETH, mld USD', kind: 'global', dec: 0, unit: ' mld' },
  { id: 'SPX', label: 'S&P 500 (FRED)', kind: 'fred', dec: 0, unit: '' },
  { id: 'NASDAQ', label: 'Nasdaq Composite (FRED)', kind: 'fred', dec: 0, unit: '' },
  { id: 'UKOIL', label: 'Ropa Brent (FRED)', kind: 'fred', dec: 2, unit: ' $' },
];

export const startAsset = (id: string): StartAsset | undefined => START_ASSETS.find((a) => a.id === id);

// ---------------------------------------------------------------- CoinGecko /global

export interface GlobalSnap { at: number; total: number; btc: number; eth: number; usdt: number; ch24: number }
const GKEY = 'cm_glob_v1';
const GHIST = 'cm_glob_hist_v1';
const DAY = 86_400_000;

export function parseGlobal(j: unknown, at = Date.now()): GlobalSnap | null {
  const d = (j as { data?: { total_market_cap?: { usd?: number }; market_cap_percentage?: Record<string, number>; market_cap_change_percentage_24h_usd?: number } }).data;
  const total = Number(d?.total_market_cap?.usd);
  const p = d?.market_cap_percentage ?? {};
  if (!(total > 0) || !Number.isFinite(Number(p.btc))) return null;
  return { at, total, btc: Number(p.btc), eth: Number(p.eth ?? 0), usdt: Number(p.usdt ?? 0), ch24: Number(d?.market_cap_change_percentage_24h_usd ?? 0) };
}

export function globalValue(id: string, g: GlobalSnap): number {
  switch (id) {
    case 'BTC.D': return g.btc;
    case 'ETH.D': return g.eth;
    case 'USDT.D': return g.usdt;
    case 'TOTAL': return g.total / 1e9;
    case 'TOTAL3': return (g.total * (1 - (g.btc + g.eth) / 100)) / 1e9;
    default: return NaN;
  }
}

const readJson = <T>(k: string, def: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : def;
  } catch {
    return def;
  }
};

/** Dopisuje odczyt do historii dziennej (jeden na dzień UTC, ostatni wygrywa). */
export function addToHistory(hist: GlobalSnap[], g: GlobalSnap): GlobalSnap[] {
  const day = Math.floor(g.at / DAY);
  const out = hist.filter((h) => Math.floor(h.at / DAY) !== day);
  out.push(g);
  return out.sort((a, b) => a.at - b.at).slice(-3000);
}

let gLoading: Promise<GlobalSnap | null> | null = null;
export function cachedGlobal(): GlobalSnap | null {
  return readJson<GlobalSnap | null>(GKEY, null);
}
export function loadGlobal(): Promise<GlobalSnap | null> {
  const c = cachedGlobal();
  if (c && Date.now() - c.at < 10 * 60_000) return Promise.resolve(c);
  if (gLoading) return gLoading;
  gLoading = fetchWithTimeout('https://api.coingecko.com/api/v3/global')
    .then((r) => r.json())
    .then((j) => {
      const g = parseGlobal(j);
      if (g) {
        try {
          localStorage.setItem(GKEY, JSON.stringify(g));
          localStorage.setItem(GHIST, JSON.stringify(addToHistory(readJson<GlobalSnap[]>(GHIST, []), g)));
        } catch {
          /* brak miejsca */
        }
      }
      return g ?? c;
    })
    .catch(() => c)
    .finally(() => (gLoading = null));
  return gLoading;
}

/** Historia dzienna: CoinMarketCap, a gdy jej brak, zapisane odczyty CoinGecko (płaskie świece). */
export function globalBars(id: string): Kline[] {
  const cmc = globalSeries(id);
  if (cmc.length) return cmc;
  return readJson<GlobalSnap[]>(GHIST, []).map((g) => {
    const v = globalValue(id, g);
    return [Math.floor(g.at / DAY) * DAY, v, v, v, v, 0] as Kline;
  }).filter((k) => Number.isFinite(k[4]));
}

// ---------------------------------------------------------------- FRED

const fredRows: Record<string, Kline[]> = {};
export async function loadFredAsset(id: string): Promise<Kline[]> {
  if (fredRows[id]?.length) return fredRows[id];
  const r = await loadSynthetic(id, '1D', () => []);
  return (fredRows[id] = r.rows);
}
export const cachedFredAsset = (id: string): Kline[] | undefined => fredRows[id];

// ---------------------------------------------------------------- notowanie

/** Notowanie z pamięci; gdy brak danych, pobiera w tle i woła onReady. ch = zmiana do poprzedniego odczytu (24h / sesja). */
export function startQuote(id: string, onReady?: () => void): { v: number; ch: number; dec: number; unit: string; per?: string } | null {
  const a = startAsset(id);
  if (!a) return null;
  if (a.kind === 'global') {
    const rows = cachedGlobalRows();
    const sig = (r: typeof rows): string => `${r.length}:${r[r.length - 1]?.join() ?? ''}`;
    void loadGlobalRows().then((r) => r.length && sig(r) !== sig(rows) && onReady?.());
    const last = rows[rows.length - 1];
    if (last && Date.now() - last[0] < 3 * DAY) {
      const v = rowValue(id, last);
      const prev = rows[rows.length - 2];
      const ch = prev ? (v / rowValue(id, prev) - 1) * 100 : NaN;
      return { v, ch, dec: a.dec, unit: a.unit };
    }
    const g = cachedGlobal();
    if (!g || Date.now() - g.at > 10 * 60_000) void loadGlobal().then((x) => x && onReady?.());
    if (!g) return null;
    const v = globalValue(id, g);
    let ch: number;
    if (id === 'TOTAL') ch = g.ch24;
    else {
      const prev = readJson<GlobalSnap[]>(GHIST, []).filter((h) => g.at - h.at >= 20 * 3600_000).pop();
      ch = prev ? (v / globalValue(id, prev) - 1) * 100 : NaN;
    }
    return { v, ch, dec: a.dec, unit: a.unit };
  }
  if (a.kind === 'fred') {
    const rows = cachedFredAsset(id);
    if (!rows) {
      void loadFredAsset(id).then(() => onReady?.()).catch(() => undefined);
      return null;
    }
    if (rows.length < 2) return null;
    const x = rows[rows.length - 1][4], y = rows[rows.length - 2][4];
    return { v: x, ch: (x / y - 1) * 100, dec: a.dec, unit: a.unit, per: 'ostatnia sesja' };
  }
  return null;
}
