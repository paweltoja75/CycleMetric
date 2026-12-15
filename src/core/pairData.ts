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

// ------------------------------------------------------------- interwały niestandardowe

/** Wszystkie interwały Chart Lab. R… to wykresy zakresowe (range bars). */
export const INTERVALS: Array<{ id: string; label: string; group: string }> = [
  ...['1s', '5s', '10s', '15s', '30s', '45s'].map((id) => ({ id, label: id.replace('s', ' s'), group: 'Sekundy' })),
  ...['1m', '2m', '3m', '5m', '10m', '15m', '30m', '45m'].map((id) => ({ id, label: id.replace('m', ' min'), group: 'Minuty' })),
  ...['1h', '2h', '3h', '4h'].map((id) => ({ id, label: id.replace('h', ' godz.'), group: 'Godziny' })),
  { id: '1D', label: '1 dzień', group: 'Dni i dłużej' },
  { id: '1W', label: '1 tydzień', group: 'Dni i dłużej' },
  { id: '1M', label: '1 miesiąc', group: 'Dni i dłużej' },
  { id: '3M', label: '3 miesiące', group: 'Dni i dłużej' },
  { id: '6M', label: '6 miesięcy', group: 'Dni i dłużej' },
  { id: '12M', label: '12 miesięcy', group: 'Dni i dłużej' },
  ...['R1', 'R10', 'R100', 'R1000'].map((id) => ({ id, label: `${id.slice(1)} ${id === 'R1' ? 'zakres' : 'zakresów'}`, group: 'Zakresy (range)' })),
];

/** Interwał bazowy Binance, mnożnik agregacji i liczba stron (po 1000 świec). */
export function intervalPlan(tf: string): { base: string; factor: number; pages: number; monthly?: boolean } {
  const m: Record<string, [string, number]> = {
    '1s': ['1s', 1], '5s': ['1s', 5], '10s': ['1s', 10], '15s': ['1s', 15], '30s': ['1s', 30], '45s': ['1s', 45],
    '1m': ['1m', 1], '2m': ['1m', 2], '3m': ['3m', 1], '5m': ['5m', 1], '10m': ['5m', 2], '15m': ['15m', 1], '30m': ['30m', 1], '45m': ['15m', 3],
    '1h': ['1h', 1], '2h': ['2h', 1], '3h': ['1h', 3], '4h': ['4h', 1],
    '1D': ['1d', 1], '1W': ['1w', 1], '1M': ['1M', 1], '3M': ['1M', 3], '6M': ['1M', 6], '12M': ['1M', 12],
    R1: ['1m', 1], R10: ['1m', 1], R100: ['15m', 1], R1000: ['4h', 1],
  };
  const [base, factor] = m[tf] ?? ['1d', 1];
  const pages = tf.startsWith('R') ? 2 : factor === 1 ? 1 : Math.min(6, Math.ceil((factor * 300) / 1000));
  return { base, factor, pages, monthly: base === '1M' };
}

/** Jak często odświeżać interwał na żywo (ms); 0 = bez automatycznego odświeżania. */
export function refreshEvery(tf: string): number {
  if (tf.endsWith('s')) return 2000;
  if (tf.endsWith('m') || tf.startsWith('R')) return 10_000;
  if (tf.endsWith('h')) return 60_000;
  return 0;
}

/** Agregacja świec: stały krok (sekundy/minuty/godziny) albo miesiące kalendarzowe. */
export function aggregate(rows: Kline[], factor: number, monthly = false, baseMs = 0): Kline[] {
  if (factor <= 1) return rows;
  const out: Kline[] = [];
  let key = NaN;
  let cur: Kline | null = null;
  for (const k of rows) {
    const d = new Date(k[0]);
    const g = monthly ? Math.floor((d.getUTCFullYear() * 12 + d.getUTCMonth()) / factor) : Math.floor(k[0] / (baseMs * factor));
    if (!cur || g !== key) {
      if (cur) out.push(cur);
      key = g;
      const t0 = monthly ? Date.UTC(Math.floor((g * factor) / 12), (g * factor) % 12, 1) : g * baseMs * factor;
      cur = [t0, k[1], k[2], k[3], k[4], k[5]];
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

/** Wielkość „ticku” do wykresów zakresowych: 1/10 000 rzędu wielkości ceny (BTC ≈ 1 USD). */
export const rangeTick = (price: number): number => Math.pow(10, Math.floor(Math.log10(Math.max(price, 1e-12))) - 4);

/**
 * Wykres zakresowy: nowa świeca zaczyna się, gdy cena przejdzie pełny zakres `size` od otwarcia.
 * Ścieżka ceny w świecy źródłowej przybliżona jako O → L → H → C (spadkowa) albo O → H → L → C.
 */
export function rangeBars(rows: Kline[], size: number, max = 1500): Kline[] {
  if (!rows.length || !(size > 0)) return [];
  const out: Kline[] = [];
  let o = rows[0][1];
  let h = o;
  let l = o;
  let vol = 0;
  let seq = 0;
  for (const k of rows) {
    const path = k[4] >= k[1] ? [k[1], k[3], k[2], k[4]] : [k[1], k[2], k[3], k[4]];
    vol += k[5];
    for (const p of path) {
      for (let guard = 0; guard < 100_000; guard++) {
        if (p > l + size) {
          const c = l + size;
          out.push([k[0] + seq++, o, c, l, c, vol]);
          vol = 0;
          o = h = l = c;
          continue;
        }
        if (p < h - size) {
          const c = h - size;
          out.push([k[0] + seq++, o, h, c, c, vol]);
          vol = 0;
          o = h = l = c;
          continue;
        }
        if (p > h) h = p;
        if (p < l) l = p;
        break;
      }
    }
  }
  out.push([rows[rows.length - 1][0] + seq, o, h, l, rows[rows.length - 1][4], vol]);
  return out.slice(-max);
}

const BASE_MS: Record<string, number> = { '1s': 1000, '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '1d': 86_400_000, '1w': 604_800_000 };

export async function klinesPaged(symbol: string, base: string, pages: number): Promise<Kline[]> {
  let end: number | undefined;
  let all: Kline[] = [];
  for (let i = 0; i < pages; i++) {
    const url = `${API}/klines?symbol=${symbol}&interval=${base}&limit=1000${end ? `&endTime=${end}` : ''}`;
    const res = await fetchWithTimeout(url);
    const raw = (await res.json()) as unknown[];
    if (!Array.isArray(raw) || !raw.length) break;
    const rows = raw.map((r) => {
      const a = r as unknown[];
      return [Number(a[0]), Number(a[1]), Number(a[2]), Number(a[3]), Number(a[4]), Number(a[5])] as Kline;
    });
    all = [...rows, ...all];
    end = rows[0][0] - 1;
    if (rows.length < 1000) break;
  }
  return all;
}

/** Świece pary dla dowolnego interwału (pobranie na żywo, bez trwałego cache dla interwałów śróddziennych). */
export async function loadInterval(id: PairId, tf: string): Promise<{ rows: Kline[]; at: number; note: string }> {
  const plan = intervalPlan(tf);
  if (['1D', '1W', '1M'].includes(tf)) {
    const r = await loadPair(id, plan.base as Interval);
    return { rows: r.rows, at: r.at, note: r.cached ? 'z cache' : 'na żywo' };
  }
  if (['3M', '6M', '12M'].includes(tf)) {
    const r = await loadPair(id, '1M');
    return { rows: aggregate(r.rows, plan.factor, true), at: r.at, note: r.cached ? 'z cache' : 'na żywo' };
  }
  const def = pairDef(id);
  let rows: Kline[];
  if (typeof def.src === 'string') rows = await klinesPaged(def.src, plan.base, plan.pages);
  else {
    const [a, b] = await Promise.all([klinesPaged(def.src[0], plan.base, plan.pages), klinesPaged(def.src[1], plan.base, plan.pages)]);
    rows = ratioKlines(a, b);
  }
  if (def.invert) rows = invertKlines(rows);
  if (tf.startsWith('R')) {
    const n = Number(tf.slice(1));
    const last = rows.length ? rows[rows.length - 1][4] : 0;
    const tick = rangeTick(last);
    return { rows: rangeBars(rows, n * tick), at: Date.now(), note: `zakres ${n} × ${tick >= 1 ? tick : tick.toPrecision(1)} = ${(n * tick).toPrecision(3)} · z świec ${plan.base}` };
  }
  return { rows: aggregate(rows, plan.factor, false, BASE_MS[plan.base] ?? 1000), at: Date.now(), note: 'na żywo' };
}
