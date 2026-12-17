/**
 * Altcoiny: indeks sezonu altów, ryzyko pojedynczych monet i „czy krwawi względem BTC”.
 * Indeks sezonu (publiczna definicja, jak Blockchaincenter): jaki % z największych altów (bez stablecoinów
 * i tokenów opakowanych) zarobił w ostatnich 90 dniach więcej niż BTC. ≥ 75 = sezon altów, ≤ 25 = sezon BTC.
 */
import type { Point } from './stats';

const DAY = 86_400_000;
const dayOf = (t: number): number => Math.floor(t / DAY) * DAY;

/** Mapa dzień → zamknięcie, żeby porównywać monety dzień w dzień. */
const byDay = (pts: Point[]): Map<number, number> => new Map(pts.map(([t, v]) => [dayOf(t), v]));

/** Zwrot w % z `days` dni do dnia `t` (null, gdy brak notowań). */
function ret(m: Map<number, number>, t: number, days: number): number | null {
  const a = m.get(t - days * DAY), b = m.get(t);
  return a && b ? b / a - 1 : null;
}

/** Historia indeksu sezonu altów (0–100) dla ostatnich `span` dni. Liczy tylko monety z notowaniem w obu dniach. */
export function altIndexSeries(btc: Point[], coins: Point[][], lookback = 90, span = 365): Point[] {
  const B = byDay(btc);
  const C = coins.map(byDay);
  const days = [...B.keys()].sort((a, b) => a - b).slice(-span);
  const out: Point[] = [];
  for (const t of days) {
    const rb = ret(B, t, lookback);
    if (rb == null) continue;
    let n = 0, up = 0;
    for (const m of C) {
      const r = ret(m, t, lookback);
      if (r == null) continue;
      n++;
      if (r > rb) up++;
    }
    if (n >= 10) out.push([t, (up / n) * 100]);
  }
  return out;
}

export function altSeasonLabel(v: number): { label: string; cls: string } {
  if (v >= 75) return { label: 'Sezon altów', cls: 'er' };
  if (v <= 25) return { label: 'Sezon bitcoina', cls: 'ok' };
  return { label: 'Bez wyraźnego sezonu', cls: 'wa' };
}

/**
 * Ryzyko monety 0–1 z tygodniowych zamknięć: ln(cena / SMA 53 tyg.) znormalizowane rosnącym min–max
 * (bez zaglądania w przyszłość, jak w modelu Cowena dla BTC, ale bez czynnika czasu, bo historia altów jest krótka).
 * Potrzeba min. 53 + 26 tygodni.
 */
export function coinRisk(weekly: Point[], sma = 53): Point[] {
  const out: Point[] = [];
  if (weekly.length < sma + 26) return out;
  let s = 0;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < weekly.length; i++) {
    s += weekly[i][1];
    if (i >= sma) s -= weekly[i - sma][1];
    if (i < sma - 1) continue;
    const x = Math.log(weekly[i][1] / (s / sma));
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
    if (i >= sma - 1 + 26 && hi > lo) out.push([weekly[i][0], (x - lo) / (hi - lo)]);
  }
  return out;
}

/** Zmiana pary moneta/BTC w % za `days` dni (np. −40 = moneta straciła 40% względem BTC). */
export function vsBtc(coin: Point[], btc: Point[], days: number): number | null {
  const C = byDay(coin), B = byDay(btc);
  const last = [...C.keys()].filter((t) => B.has(t)).sort((a, b) => b - a)[0];
  if (last == null) return null;
  const rc = ret(C, last, days), rb = ret(B, last, days);
  return rc == null || rb == null ? null : ((1 + rc) / (1 + rb) - 1) * 100;
}

/** „Czy krwawi”: słabsza od BTC i w 90 dniach, i w roku. */
export function bleeds(v90: number | null, v365: number | null): boolean | null {
  if (v90 == null || v365 == null) return null;
  return v90 < 0 && v365 < 0;
}

// ------------------------------------------------------------- wybór monet

const STABLE = new Set(['usdt', 'usdc', 'dai', 'fdusd', 'tusd', 'usde', 'usds', 'pyusd', 'usdd', 'busd', 'frax', 'usd0', 'rlusd', 'gusd', 'lusd', 'eurc', 'eurt', 'susde', 'usdx', 'usdtb', 'bfusd', 'usd1', 'usdg', 'usdf', 'crvusd', 'gho', 'usdb', 'susds', 'buidl', 'usyc', 'ustb', 'syrupusdc']);
const NOT_ALT = new Set(['btc', 'wbtc', 'cbbtc', 'lbtc', 'tbtc', 'solvbtc', 'btcb', 'weth', 'steth', 'wsteth', 'wbeth', 'reth', 'weeth', 'ezeth', 'rseth', 'meth', 'cbeth', 'bnsol', 'jitosol', 'msol', 'jupsol', 'xaut', 'paxg', 'wtrx', 'stkaave', 'figr_heloc', 'bsc-usd']);

export interface MarketRow { id: string; symbol: string; name: string; market_cap?: number }

/** Z listy CoinGecko (wg kapitalizacji) zostawia alty: bez stablecoinów, złota, BTC i tokenów opakowanych/stakowanych. */
export function pickAlts(rows: MarketRow[], n = 60): MarketRow[] {
  const out: MarketRow[] = [];
  for (const r of rows) {
    const s = String(r.symbol || '').toLowerCase();
    const name = String(r.name || '');
    if (!s || STABLE.has(s) || NOT_ALT.has(s)) continue;
    if (/usd|eur/.test(s) || /\b(USD|Dollar|Euro|Wrapped|Staked|Bridged|Restaked|Liquid Staking)\b/i.test(name)) continue;
    if (out.some((x) => x.symbol.toLowerCase() === s)) continue;
    out.push(r);
    if (out.length >= n) break;
  }
  return out;
}
