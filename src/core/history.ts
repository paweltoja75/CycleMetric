/**
 * Wczesna historia BTC/USD (2011–2017) z publicznego API Bitstamp, żeby wykresy
 * i porównywarka cykli sięgały wstecz dalej niż Binance (od 17.08.2017).
 */
import { fetchWithTimeout, type Kline } from './dataClient';

const BITSTAMP = 'https://www.bitstamp.net/api/v2/ohlc/btcusd/';
const DAY = 86_400_000;
export const EARLY_START = Date.UTC(2011, 7, 18);

export async function fetchEarlyDaily(until: number): Promise<Kline[]> {
  const out: Kline[] = [];
  let start = EARLY_START / 1000;
  for (let guard = 0; guard < 6 && start * 1000 < until; guard++) {
    const res = await fetchWithTimeout(`${BITSTAMP}?step=86400&limit=1000&start=${start}`, 10000);
    const j = (await res.json()) as { data?: { ohlc?: Array<Record<string, string>> } };
    const rows = (j.data?.ohlc ?? [])
      .map((r): Kline => [Number(r.timestamp) * 1000, Number(r.open), Number(r.high), Number(r.low), Number(r.close), Number(r.volume)])
      .filter((k) => k[0] < until && k[4] > 0);
    if (!rows.length) break;
    out.push(...rows);
    start = rows[rows.length - 1][0] / 1000 + 86400;
    if (rows.length < 1000) break;
  }
  return out;
}

/** Łączy wczesną historię z głównymi świecami dziennymi (bez duplikatów dni). */
export function mergeDaily(early: Kline[] | undefined, daily: Kline[]): Kline[] {
  if (!early?.length || !daily.length) return daily;
  const first = daily[0][0];
  return [...early.filter((k) => k[0] < first - DAY / 2), ...daily];
}

/** Świece tygodniowe (od poniedziałku, UTC) zbudowane ze świec dziennych. */
export function weeklyFromDaily(daily: Kline[]): Kline[] {
  const out: Kline[] = [];
  let cur: Kline | null = null;
  for (const k of daily) {
    const d = new Date(k[0]);
    const monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * DAY;
    if (!cur || cur[0] !== monday) {
      if (cur) out.push(cur);
      cur = [monday, k[1], k[2], k[3], k[4], k[5]];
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

export function mergeWeekly(early: Kline[] | undefined, weekly: Kline[]): Kline[] {
  if (!early?.length || !weekly.length) return weekly;
  const first = weekly[0][0];
  return [...weeklyFromDaily(early).filter((k) => k[0] + 7 * DAY <= first), ...weekly];
}
