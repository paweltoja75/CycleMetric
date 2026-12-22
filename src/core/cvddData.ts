/**
 * CVDD (Cumulative Value Days Destroyed) z API Bitbo. Wymaga własnego klucza
 * użytkownika (plan Bitbo Pro++). Klucz jest wpisywany w aplikacji i zostaje
 * tylko w pamięci telefonu, nigdy w repozytorium.
 */
export const CVDD_KEY = 'cm_bitbo_key';
const CACHE = 'cm_cvdd_v1';
const TTL = 12 * 3600_000;

export interface CvddPoint {
  t: number;
  v: number;
}

export function getCvddKey(): string {
  try {
    return localStorage.getItem(CVDD_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setCvddKey(k: string): void {
  try {
    if (k.trim()) localStorage.setItem(CVDD_KEY, k.trim());
    else localStorage.removeItem(CVDD_KEY);
    localStorage.removeItem(CACHE);
  } catch {
    /* brak miejsca */
  }
}

export function parseCvdd(json: unknown): CvddPoint[] {
  const rows = (json as { data?: unknown[] })?.data;
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => (Array.isArray(r) ? { t: Date.parse(`${r[0]}T00:00:00Z`), v: Number(r[1]) } : null))
    .filter((p): p is CvddPoint => !!p && Number.isFinite(p.t) && Number.isFinite(p.v) && p.v > 0)
    .sort((a, b) => a.t - b.t);
}

export function cachedCvdd(): { pts: CvddPoint[]; at: number } | null {
  try {
    const raw = localStorage.getItem(CACHE);
    return raw ? (JSON.parse(raw) as { pts: CvddPoint[]; at: number }) : null;
  } catch {
    return null;
  }
}

/** Pobiera CVDD od 2011-08-06. Zwraca błąd czytelny dla użytkownika. */
export async function loadCvdd(force = false): Promise<{ pts: CvddPoint[]; error?: string }> {
  const key = getCvddKey();
  if (!key) return { pts: [], error: 'Brak klucza API Bitbo.' };
  const c = cachedCvdd();
  if (!force && c && Date.now() - c.at < TTL && c.pts.length) return { pts: c.pts };
  const end = new Date().toISOString().slice(0, 10);
  const url = `https://charts.bitbo.io/api/v1/cvdd/?start_date=2011-08-06&end_date=${end}&api_key=${encodeURIComponent(key)}`;
  try {
    // Bitbo przyjmuje klucz w parametrze api_key (wg przykładu cURL w dokumentacji).
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return { pts: c?.pts ?? [], error: `Bitbo odpowiedziało błędem ${res.status}${res.status === 401 || res.status === 403 ? ' (sprawdź klucz)' : ''}.` };
    const pts = parseCvdd(await res.json());
    if (!pts.length) return { pts: c?.pts ?? [], error: 'Bitbo zwróciło puste dane.' };
    try {
      localStorage.setItem(CACHE, JSON.stringify({ pts, at: Date.now() }));
    } catch {
      /* za dużo danych */
    }
    return { pts };
  } catch {
    return { pts: c?.pts ?? [], error: 'Brak połączenia z Bitbo.' };
  }
}

// ------------------------------------------------- darmowe źródło: CoinMetrics

const CM_CACHE = 'cm_rcap_v3';
const CM_URL =
  'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapMrktCurUSD,CapMVRVCur,SplyCur&frequency=1d&start_time=2010-09-01&page_size=10000';
const CM_CSV = 'https://raw.githubusercontent.com/coinmetrics/data/master/csv/btc.csv';

export interface OnchainSeries {
  /** realized cap (USD) = kapitalizacja / MVRV */
  rcap: CvddPoint[];
  /** realized price (USD) = realized cap / podaż */
  rprice: CvddPoint[];
}

function build(rows: Array<{ t: number; m: number; mvrv: number; s: number }>): OnchainSeries {
  const rcap: CvddPoint[] = [];
  const rprice: CvddPoint[] = [];
  for (const r of rows.sort((a, b) => a.t - b.t)) {
    const rc = r.m / r.mvrv;
    if (!Number.isFinite(r.t) || !Number.isFinite(rc) || rc <= 0) continue;
    rcap.push({ t: r.t, v: rc });
    if (Number.isFinite(r.s) && r.s > 0) rprice.push({ t: r.t, v: rc / r.s });
  }
  return { rcap, rprice };
}

export function parseCoinMetrics(json: unknown): OnchainSeries {
  const rows = (json as { data?: Array<Record<string, string>> })?.data;
  if (!Array.isArray(rows)) return { rcap: [], rprice: [] };
  return build(rows.map((r) => ({ t: Date.parse(r.time), m: Number(r.CapMrktCurUSD), mvrv: Number(r.CapMVRVCur), s: Number(r.SplyCur) })));
}

export function parseCoinMetricsCsv(csv: string): OnchainSeries {
  const lines = csv.trim().split('\n');
  const head = lines[0].split(',');
  const [it, im, iv, is] = ['time', 'CapMrktCurUSD', 'CapMVRVCur', 'SplyCur'].map((k) => head.indexOf(k));
  if (it < 0 || im < 0 || iv < 0) return { rcap: [], rprice: [] };
  const rows = [];
  for (let k = 1; k < lines.length; k++) {
    const c = lines[k].split(',');
    const t = Date.parse(`${c[it]}T00:00:00Z`);
    if (t >= Date.UTC(2010, 8, 1)) rows.push({ t, m: Number(c[im]), mvrv: Number(c[iv]), s: is >= 0 ? Number(c[is]) : NaN });
  }
  return build(rows);
}

/** Zapis w pamięci telefonu: dzień i liczba w tablicach, 2–3× mniej miejsca niż obiekty (limit pamięci to ok. 5 MB). */
const pack = (p: CvddPoint[], d: number): Array<[number, number]> => p.map((x) => [Math.round(x.t / 86_400_000), +x.v.toFixed(d)]);
const unpack = (p: Array<[number, number]>): CvddPoint[] => p.map(([t, v]) => ({ t: t * 86_400_000, v }));

export function cachedOnchain(): (OnchainSeries & { at: number; note: string }) | null {
  try {
    const c = JSON.parse(localStorage.getItem(CM_CACHE) || 'null') as { rcap: Array<[number, number]>; rprice: Array<[number, number]>; at: number; note: string } | null;
    return c ? { ...c, rcap: unpack(c.rcap), rprice: unpack(c.rprice) } : null;
  } catch { return null; }
}

/** Realized cap i realized price BTC od 2010 (CoinMetrics Community API, bez klucza; zapas: ich publiczny CSV). */
export async function loadOnchain(): Promise<OnchainSeries & { note: string }> {
  const c = cachedOnchain();
  if (c && Date.now() - c.at < TTL && c.rcap.length) return c;
  let d: OnchainSeries = { rcap: [], rprice: [] };
  let note = '';
  try {
    const res = await fetch(CM_URL, { headers: { Accept: 'application/json' } });
    if (res.ok) d = parseCoinMetrics(await res.json());
    note = 'CoinMetrics Community API';
  } catch {
    /* spróbuj CSV */
  }
  if (!d.rcap.length) {
    try {
      const res = await fetch(CM_CSV);
      if (res.ok) d = parseCoinMetricsCsv(await res.text());
      note = d.rcap.length ? `CoinMetrics CSV (dane do ${new Date(d.rcap[d.rcap.length - 1].t).toLocaleDateString('pl-PL')})` : '';
    } catch {
      /* brak sieci */
    }
  }
  if (d.rcap.length) {
    try {
      localStorage.removeItem('cm_rcap_v2');
      localStorage.setItem(CM_CACHE, JSON.stringify({ rcap: pack(d.rcap, 0), rprice: pack(d.rprice, 2), at: Date.now(), note }));
    } catch {
      /* za dużo danych */
    }
  }
  return { ...d, note: d.rcap.length ? note : 'Nie udało się pobrać danych z CoinMetrics.' };
}
