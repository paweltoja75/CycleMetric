import { fetchWithTimeout, type Kline } from './dataClient';

/**
 * Pary w Chart Lab („względem czego”). Ceny z Binance (bez klucza).
 * Złoto: PAXG (token 1 uncji złota, notowany od 09.2019) — dobry, darmowy zamiennik XAU/USD.
 * Pary ilorazowe liczymy świeca po świecy po wyrównaniu czasu otwarcia.
 */

export type PairId = string;
export type Interval = '1d' | '1w' | '1M';

export interface PairDef {
  id: PairId;
  label: string;
  /** Liczba miejsc po przecinku na osi i w odczytach. */
  decimals: number;
  unit: string;
  note: string;
  /** Symbol Binance albo wyrażenie ilorazowe [licznik, mianownik]. */
  src: string | [string, string];
  invert?: boolean;
}

export const PAIRS: PairDef[] = [
  { id: 'BTC/USD', label: 'BTC/USD', decimals: 0, unit: 'USD', note: 'Bitcoin w dolarach (historia od 2011).', src: 'BTCUSDT' },
  { id: 'BTC/XAU', label: 'BTC/złoto', decimals: 2, unit: 'oz', note: 'Ile uncji złota kosztuje 1 BTC. Zdejmuje „filtr dolara”.', src: ['BTCUSDT', 'PAXGUSDT'] },
  { id: 'XAU/BTC', label: 'Złoto/BTC', decimals: 5, unit: 'BTC', note: 'Ile BTC kosztuje uncja złota (odwrotność BTC/XAU).', src: ['BTCUSDT', 'PAXGUSDT'], invert: true },
  { id: 'XAU/USD', label: 'Złoto/USD', decimals: 0, unit: 'USD', note: 'Uncja złota w dolarach (PAXG, od 09.2019).', src: 'PAXGUSDT' },
  { id: 'ETH/USD', label: 'ETH/USD', decimals: 0, unit: 'USD', note: 'Ethereum w dolarach.', src: 'ETHUSDT' },
  { id: 'ETH/BTC', label: 'ETH/BTC', decimals: 5, unit: 'BTC', note: 'Siła ETH względem BTC. Spadek = altcoiny „krwawią” wobec BTC.', src: 'ETHBTC' },
  { id: 'SOL/BTC', label: 'SOL/BTC', decimals: 6, unit: 'BTC', note: 'Siła SOL względem BTC.', src: 'SOLBTC' },
  { id: 'LINK/BTC', label: 'LINK/BTC', decimals: 7, unit: 'BTC', note: 'Siła LINK względem BTC.', src: 'LINKBTC' },
];

/**
 * Definicja pary. Pary spoza listy (własne, np. SOL/USD, DOGE/BTC, ETH/XAU) budujemy z symboli Binance:
 * USD → para z USDT, BTC/ETH → bezpośrednia para, XAU → iloraz z PAXG.
 */
export function pairDef(id: string): PairDef {
  const known = PAIRS.find((p) => p.id === id);
  if (known) return known;
  const m = /^([A-Z0-9]{2,10})\/([A-Z0-9]{2,10})$/.exec(id.trim().toUpperCase());
  if (!m) return PAIRS[0];
  const [, base, quote] = m;
  const usd = (a: string) => (a === 'XAU' ? 'PAXGUSDT' : a + 'USDT');
  let src: PairDef['src'];
  if (quote === 'USD' || quote === 'USDT') src = usd(base);
  else if (quote === 'XAU' || base === 'XAU') src = [usd(base), usd(quote)];
  else src = base + quote;
  return { id, label: id, decimals: quote === 'BTC' || quote === 'ETH' ? 6 : 2, unit: quote, note: 'Para własna z Binance.', src };
}

/** Szybki odczyt z cache: ostatnia cena i zmiana 24h (z dziennych świec). */
export function quickQuote(id: string): { v: number; ch: number; dec: number; unit: string } | null {
  const c = cachedPair(id, '1d');
  if (!c || c.rows.length < 2) return null;
  const a = c.rows[c.rows.length - 2][4];
  const b = c.rows[c.rows.length - 1][4];
  const d = pairDef(id);
  return { v: b, ch: (b / a - 1) * 100, dec: d.decimals, unit: d.unit === 'USD' ? '' : ' ' + d.unit };
}

const API = 'https://api.binance.com/api/v3';
const CACHE_PREFIX = 'cm_pair_v1_';
const TTL = 30 * 60 * 1000;

/** Iloraz dwóch serii świec (wyrównanie po czasie otwarcia). High/Low przybliżone ilorazem odpowiednich skrajów. */
export function ratioKlines(num: Kline[], den: Kline[]): Kline[] {
  const byT = new Map(den.map((k) => [k[0], k]));
  const out: Kline[] = [];
  for (const a of num) {
    const b = byT.get(a[0]);
    if (!b || !(b[1] > 0 && b[2] > 0 && b[3] > 0 && b[4] > 0)) continue;
    const o = a[1] / b[1];
    const c = a[4] / b[4];
    const h = Math.max(o, c, a[2] / b[2]);
    const l = Math.min(o, c, a[3] / b[3]);
    out.push([a[0], o, h, l, c, a[5]]);
  }
  return out;
}

/** Odwrócenie pary (np. BTC/XAU → XAU/BTC): High i Low zamieniają się miejscami. */
export function invertKlines(rows: Kline[]): Kline[] {
  return rows.filter((k) => k[1] > 0 && k[2] > 0 && k[3] > 0 && k[4] > 0).map((k) => [k[0], 1 / k[1], 1 / k[3], 1 / k[2], 1 / k[4], k[5]]);
}

/** Świece miesięczne z dziennych (UTC). */
export function monthlyFromDaily(daily: Kline[]): Kline[] {
  const out: Kline[] = [];
  let cur: Kline | null = null;
  for (const k of daily) {
    const d = new Date(k[0]);
    const m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    if (!cur || cur[0] !== m) {
      if (cur) out.push(cur);
      cur = [m, k[1], k[2], k[3], k[4], k[5]];
    } else {
      cur[2] = Math.max(cur[2], k[2]);
      cur[3] = Math.min(cur[3], k[3]);
      cur[4] = k[4];
      cur[5] += k[5];
    }
  }
  if (cur) out.push(cur);
  return out;
}

async function klines(symbol: string, interval: Interval): Promise<Kline[]> {
  const limit = interval === '1d' ? 1000 : 1000;
  const res = await fetchWithTimeout(`${API}/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
  const raw = (await res.json()) as unknown[];
  if (!Array.isArray(raw)) throw new Error('Nieprawidłowa odpowiedź świec');
  return raw.map((r) => {
    const a = r as unknown[];
    return [Number(a[0]), Number(a[1]), Number(a[2]), Number(a[3]), Number(a[4]), Number(a[5])] as Kline;
  });
}

interface CacheEntry {
  at: number;
  rows: Kline[];
}

export function cachedPair(id: PairId, interval: Interval): CacheEntry | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + id + '_' + interval);
    return raw ? (JSON.parse(raw) as CacheEntry) : null;
  } catch {
    return null;
  }
}

/** Pobiera świece pary (z 30-minutowym cache). Zwraca też informację, czy to dane z cache. */
export async function loadPair(id: PairId, interval: Interval): Promise<{ rows: Kline[]; at: number; cached: boolean }> {
  const c = cachedPair(id, interval);
  if (c && Date.now() - c.at < TTL && c.rows.length) return { ...c, cached: true };
  const def = pairDef(id);
  try {
    let rows: Kline[];
    if (typeof def.src === 'string') rows = await klines(def.src, interval);
    else {
      const [a, b] = await Promise.all([klines(def.src[0], interval), klines(def.src[1], interval)]);
      rows = ratioKlines(a, b);
    }
    if (def.invert) rows = invertKlines(rows);
    const entry = { at: Date.now(), rows };
    try {
      localStorage.setItem(CACHE_PREFIX + id + '_' + interval, JSON.stringify(entry));
    } catch {
      /* brak miejsca */
    }
    return { ...entry, cached: false };
  } catch (e) {
    if (c?.rows.length) return { ...c, cached: true };
    throw e;
  }
}
