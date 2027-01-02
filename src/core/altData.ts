/**
 * Dane altcoinów bez klucza: lista największych monet z CoinGecko (/coins/markets),
 * świece dzienne i tygodniowe z Binance (pary …USDT). Liczymy od razu wyniki (indeks sezonu altów,
 * ryzyko monet, siła względem BTC) i zapisujemy tylko je, żeby nie zapychać pamięci telefonu. Cache 12 h.
 */
import { altIndexSeries, coinRisk, pickAlts, vsBtc, type MarketRow } from '../math/altseason';
import { advanceDecline } from '../math/signals0201';
import type { Point } from '../math/stats';
import { fetchWithTimeout } from './dataClient';

const KEY = 'cm_alt_v1';
const BIN = 'https://api.binance.com/api/v3/klines';

export interface AltCoin {
  sym: string;
  name: string;
  price: number;
  risk: number | null;
  /** Ryzyko 4 tygodnie temu. */
  riskPrev: number | null;
  v90: number | null;
  v365: number | null;
  /** Ile tygodni historii na Binance. */
  weeks: number;
}

export interface AltCache { at: number; index: number; series: Point[]; coins: AltCoin[]; n: number;
  /** Linia zwyżek i zniżek tych samych monet (starsze zapisy jej nie mają). */ adl?: Point[] }

/** Zapasowa lista, gdy CoinGecko nie odpowiada (duże alty notowane na Binance). */
const FALLBACK = 'ETH XRP BNB SOL DOGE ADA TRX LINK AVAX SUI XLM TON HBAR BCH LTC DOT UNI NEAR APT ICP ETC AAVE PEPE SHIB POL RENDER FET ATOM ARB OP FIL INJ TIA STX IMX ALGO VET GRT SEI TAO ENA WLD ONDO JUP BONK QNT CRV LDO SAND MANA'.split(' ');

export const cachedAlt = (): AltCache | null => {
  try {
    const r = localStorage.getItem(KEY);
    return r ? (JSON.parse(r) as AltCache) : null;
  } catch {
    return null;
  }
};

async function closes(sym: string, interval: '1d' | '1w', limit: number): Promise<Point[]> {
  const j = (await (await fetchWithTimeout(`${BIN}?symbol=${sym}USDT&interval=${interval}&limit=${limit}`, 12000)).json()) as unknown[][];
  if (!Array.isArray(j)) return [];
  return j.map((k) => [Number(k[0]), Number(k[4])] as Point).filter((p) => p[1] > 0);
}

async function topList(): Promise<Array<{ sym: string; name: string }>> {
  try {
    const rows = (await (await fetchWithTimeout('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=120&page=1', 12000)).json()) as MarketRow[];
    const alts = pickAlts(Array.isArray(rows) ? rows : [], 75);
    if (alts.length >= 30) return alts.map((r) => ({ sym: r.symbol.toUpperCase(), name: r.name }));
  } catch {
    /* zapasowa lista */
  }
  return FALLBACK.map((s) => ({ sym: s, name: s }));
}

let running: Promise<AltCache | null> | null = null;

export function loadAlt(force = false, onProgress?: (done: number, all: number) => void): Promise<AltCache | null> {
  const c = cachedAlt();
  if (!force && c?.adl && Date.now() - c.at < 12 * 3600_000) return Promise.resolve(c);
  if (running) return running;
  running = (async () => {
    try {
      const btcD = await closes('BTC', '1d', 460);
      if (btcD.length < 100) return c;
      const list = await topList();
      const got: Array<{ sym: string; name: string; d: Point[]; w: Point[] }> = [];
      // po 6 naraz; monety spoza Binance (błąd symbolu) pomijamy, aż zbierzemy 50
      for (let i = 0; i < list.length && got.length < 50; i += 6) {
        const part = list.slice(i, i + 6);
        const res = await Promise.all(
          part.map(async (x) => {
            try {
              const [d, w] = await Promise.all([closes(x.sym, '1d', 460), closes(x.sym, '1w', 1000)]);
              return d.length >= 30 ? { ...x, d, w } : null;
            } catch {
              return null;
            }
          }),
        );
        for (const r of res) if (r && got.length < 50) got.push(r);
        onProgress?.(got.length, 50);
      }
      if (got.length < 15) return c;
      const series = altIndexSeries(btcD, got.map((g) => g.d), 90, 365);
      const btcW = await closes('BTC', '1w', 1000).catch(() => [] as Point[]);
      const coins: AltCoin[] = got.map((g) => {
        const r = coinRisk(g.w);
        const wkBtc = btcW.length ? btcW : btcD;
        return {
          sym: g.sym,
          name: g.name,
          price: g.d[g.d.length - 1][1],
          risk: r.length ? r[r.length - 1][1] : null,
          riskPrev: r.length > 4 ? r[r.length - 5][1] : null,
          v90: vsBtc(g.d, btcD, 90),
          v365: vsBtc(g.d, btcD, 365) ?? (g.w.length > 53 ? vsBtc(g.w, wkBtc, 364) : null),
          weeks: g.w.length,
        };
      });
      if (!series.length) return c;
      const d: AltCache = { at: Date.now(), index: series[series.length - 1][1], series, coins, n: got.length, adl: advanceDecline(got.map((g) => g.d.filter((p) => p[0] + 86_400_000 <= Date.now()))) };
      try {
        localStorage.setItem(KEY, JSON.stringify(d));
      } catch {
        /* brak miejsca */
      }
      return d;
    } catch {
      return c;
    } finally {
      running = null;
    }
  })();
  return running;
}
