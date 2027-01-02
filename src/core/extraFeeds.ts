/**
 * Małe darmowe źródła bez klucza (sugestie #319–#340, 2.01.2027). Jeden wzór: odczyt z pamięci od razu, pobranie najwyżej raz na `ttl`,
 * a gdy źródło milczy, zostaje ostatni zapis.
 */
import { parseCot, type CotRow, type Depth, bookDepth, type FlowBar } from '../math/signals0201';
import type { Point } from '../math/stats';
import { fetchWithTimeout } from './dataClient';
import { parseGdelt, pushHistory } from './streetData';

const H = 3600_000, DAY = 24 * H;
interface Saved<T> { at: number; v: T }
export interface Feed<T> { cached: () => T | null; at: () => number | null; load: () => Promise<T | null> }

function feed<T>(key: string, ttl: number, get: () => Promise<T | null>): Feed<T> {
  let mem: Saved<T> | null = null, busy: Promise<T | null> | null = null, tried = 0;
  const read = (): Saved<T> | null => { try { const r = localStorage.getItem(key); return r ? (JSON.parse(r) as Saved<T>) : mem; } catch { return mem; } };
  return {
    cached: () => read()?.v ?? null,
    at: () => read()?.at ?? null,
    load: () => {
      const c = read();
      if (c && Date.now() - c.at < ttl) return Promise.resolve(c.v);
      // po nieudanej próbie czekamy 5 minut, żeby przerysowania karty nie pytały w kółko
      if (Date.now() - tried < 5 * 60_000 && !busy) return Promise.resolve(c?.v ?? null);
      return (busy ??= (async () => {
        tried = Date.now();
        try {
          const v = await get();
          if (v == null) return c?.v ?? null;
          mem = { at: Date.now(), v };
          try { localStorage.setItem(key, JSON.stringify(mem)); } catch { /* brak miejsca */ }
          return v;
        } catch { return c?.v ?? null; }
      })().finally(() => { busy = null; }));
    },
  };
}
const json = async (url: string, ms = 15000): Promise<unknown> => (await fetchWithTimeout(url, ms)).json();

// ---------------------------------------------------------------- budowa centrów danych (Census, plik datahub.io)
/** Kolumna `data_centers` z miesięcznego pliku wydatków budowlanych USA: mln USD w tempie rocznym. */
export function parseDataCenters(csv: string): Point[] {
  const l = csv.trim().split(/\r?\n/), h = l[0]?.split(',') ?? [], im = h.indexOf('month'), ic = h.indexOf('data_centers');
  if (im < 0 || ic < 0) return [];
  return l.slice(1).flatMap((x) => { const c = x.split(','), t = Date.parse(c[im].slice(0, 7) + '-01T00:00:00Z'), v = Number(c[ic]); return c[ic] && Number.isFinite(t) && v > 0 ? [[t, v] as Point] : []; });
}
export const dataCenters = feed<Point[]>('cm_dcenters_v1', 3 * DAY, async () => {
  const p = parseDataCenters(await (await fetchWithTimeout('https://datahub.io/core/us-construction-spending/_r/-/data/main.csv', 20000)).text());
  return p.length > 12 ? p : null;
});

// ---------------------------------------------------------------- CFTC: kto trzyma kontrakty CME
export const cot = feed<CotRow[]>('cm_cot_v1', DAY, async () => {
  const p = parseCot(await json('https://publicreporting.cftc.gov/resource/gpe5-46if.json?cftc_contract_market_code=133741&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=500&$select=report_date_as_yyyy_mm_dd,open_interest_all,asset_mgr_positions_long,asset_mgr_positions_short,lev_money_positions_long,lev_money_positions_short', 20000));
  return p.length > 20 ? p : null;
});

// ---------------------------------------------------------------- spot i kontrakty na Binance
export function parseFlow(j: unknown): FlowBar[] {
  return (Array.isArray(j) ? (j as unknown[][]) : []).map((k) => [Number(k[0]), Number(k[7]), Number(k[10])] as FlowBar).filter((x) => x[1] > 0 && x[2] >= 0);
}
export interface FlowData { spot: FlowBar[]; perp: FlowBar[] }
export const flow = feed<FlowData>('cm_flow_v1', 3 * H, async () => {
  const q = 'klines?symbol=BTCUSDT&interval=1d&limit=366', shut = (x: FlowBar[]): FlowBar[] => x.filter((b) => b[0] + DAY <= Date.now()).map(([t, v, b]) => [t, Math.round(v), Math.round(b)]);
  const [s, p] = await Promise.all([json('https://api.binance.com/api/v3/' + q), json('https://fapi.binance.com/fapi/v1/' + q).catch(() => [])]);
  const d = { spot: shut(parseFlow(s)), perp: shut(parseFlow(p)) };
  return d.spot.length > 60 ? d : null;
});
export const book = feed<Depth>('cm_book_v1', 10 * 60_000, async () => {
  const j = (await json('https://api.binance.com/api/v3/depth?symbol=BTCUSDT&limit=5000')) as { bids?: string[][]; asks?: string[][] };
  const n = (a?: string[][]): Array<[number, number]> => (a ?? []).map((x) => [Number(x[0]), Number(x[1])]);
  return bookDepth(n(j.bids), n(j.asks));
});

// ---------------------------------------------------------------- finansowanie na giełdzie zdecentralizowanej (Hyperliquid)
/** Stawka godzinowa → % rocznie. */
export function parseHyper(j: unknown): Point[] {
  return (Array.isArray(j) ? (j as Array<{ time?: number; fundingRate?: string }>) : []).map((x) => [Number(x.time), Number(x.fundingRate) * 24 * 365 * 100] as Point).filter((p) => p[0] > 0 && Number.isFinite(p[1]));
}
export const dexFunding = feed<Point[]>('cm_dexfund_v1', H, async () => {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'fundingHistory', coin: 'BTC', startTime: Date.now() - 7 * DAY }), signal: ctl.signal });
    const p = r.ok ? parseHyper(await r.json()) : [];
    return p.length > 24 ? p : null;
  } finally { clearTimeout(timer); }
});

// ---------------------------------------------------------------- słowa paniki w prasie (zamiast Google Trends)
export const panic = feed<Point[]>('cm_panic_v1', 3 * DAY, async () => {
  const q = encodeURIComponent('("bitcoin crash" OR "bitcoin plunge" OR "sell bitcoin")');
  const p = parseGdelt(await json(`https://api.gdeltproject.org/api/v2/doc/doc?query=${q}&mode=timelinevol&format=json&startdatetime=20171101000000&enddatetime=${new Date().toISOString().slice(0, 10).replace(/-/g, '')}000000`, 30000));
  return p.length > 300 && p.every((x) => x[1] >= 0 && x[1] < 100) ? p.map(([t, v]) => [t, +v.toFixed(4)] as Point) : null;
});

// ---------------------------------------------------------------- Coinbase w App Store (USA, finanse)
/** Miejsce aplikacji na liście darmowych z kategorii Finanse. 101 = poza setką. */
export function parseAppRank(j: unknown, id = 'com.coinbase.Coinbase'): number | null {
  const e = (j as { feed?: { entry?: Array<{ id?: { attributes?: Record<string, string> } }> } })?.feed?.entry;
  if (!Array.isArray(e) || e.length < 50) return null;
  const i = e.findIndex((x) => x.id?.attributes?.['im:bundleId'] === id);
  return i < 0 ? 101 : i + 1;
}
/** Apple pokazuje tylko dzisiejszą listę, więc historia rośnie od pierwszego otwarcia karty. */
export const appRank: Feed<Point[]> = feed<Point[]>('cm_apprank_v1', 12 * H, async () => {
  const r = parseAppRank(await json('https://itunes.apple.com/us/rss/topfreeapplications/limit=100/genre=6015/json'));
  return r == null ? null : pushHistory(appRank.cached() ?? [], Math.floor(Date.now() / DAY) * DAY, r);
});
