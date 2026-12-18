/**
 * Wykresy syntetyczne: wzory z symboli jak w TradingView, np. „SPX/UNRATE”,
 * „XAUUSD/XCUUSD”, „BTCUSD*NDX*WM2NS/(US10Y*DXY)”.
 * Źródła bez klucza: Binance (krypto, PAXG jako złoto), FRED (makro, indeksy), historia BTC aplikacji.
 */
import { fetchWithTimeout, type Kline } from './dataClient';
import { parseFredCsv } from './macroData';
import { klinesPaged, monthlyFromDaily } from './pairData';
import { GLOBAL_IDS, globalSeries, loadGlobalRows } from './globalHistory';

// ------------------------------------------------------------------ parser

export type Node =
  | { k: 'num'; v: number }
  | { k: 'sym'; s: string }
  | { k: 'neg'; a: Node }
  | { k: 'op'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node };

export function parseFormula(src: string): Node {
  const toks = src.toUpperCase().match(/\d+(?:[.,]\d+)?(?![A-Z0-9_!:.])|[A-Z0-9_.!:]+|[-+*/^()]/g) ?? [];
  const joined = toks.join('');
  if (joined.replace(/\s/g, '') !== src.toUpperCase().replace(/\s/g, '')) throw new Error('Niedozwolony znak we wzorze.');
  let i = 0;
  const peek = () => toks[i];
  const take = () => toks[i++];
  const prim = (): Node => {
    const t = take();
    if (t === undefined) throw new Error('Wzór urwany na końcu.');
    if (t === '(') {
      const n = expr();
      if (take() !== ')') throw new Error('Brak zamykającego nawiasu.');
      return n;
    }
    if (/^\d+(?:[.,]\d+)?$/.test(t)) return { k: 'num', v: Number(t.replace(',', '.')) };
    if (/^[A-Z0-9_.!:]+$/.test(t)) return { k: 'sym', s: t };
    throw new Error(`Nieoczekiwany znak „${t}”.`);
  };
  const pow = (): Node => {
    const a = prim();
    if (peek() === '^') {
      take();
      return { k: 'op', op: '^', a, b: unary() };
    }
    return a;
  };
  const unary = (): Node => {
    if (peek() === '-') {
      take();
      return { k: 'neg', a: unary() };
    }
    if (peek() === '+') take();
    return pow();
  };
  const term = (): Node => {
    let a = unary();
    while (peek() === '*' || peek() === '/') {
      const op = take() as '*' | '/';
      a = { k: 'op', op, a, b: unary() };
    }
    return a;
  };
  const expr = (): Node => {
    let a = term();
    while (peek() === '+' || peek() === '-') {
      const op = take() as '+' | '-';
      a = { k: 'op', op, a, b: term() };
    }
    return a;
  };
  const n = expr();
  if (i < toks.length) throw new Error(`Nadmiarowy fragment „${toks.slice(i).join('')}”.`);
  return n;
}

export function symbolsOf(n: Node, out = new Set<string>()): Set<string> {
  if (n.k === 'sym') out.add(n.s);
  else if (n.k === 'neg') symbolsOf(n.a, out);
  else if (n.k === 'op') {
    symbolsOf(n.a, out);
    symbolsOf(n.b, out);
  }
  return out;
}

export function evalNode(n: Node, env: (s: string) => number): number {
  switch (n.k) {
    case 'num':
      return n.v;
    case 'sym':
      return env(n.s);
    case 'neg':
      return -evalNode(n.a, env);
    case 'op': {
      const a = evalNode(n.a, env);
      const b = evalNode(n.b, env);
      return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : n.op === '/' ? a / b : Math.pow(a, b);
    }
  }
}

// ------------------------------------------------------------------ symbole

type Source = { kind: 'binance'; symbol: string } | { kind: 'global'; id: string } | { kind: 'fred'; id: string; yoy?: boolean } | { kind: 'btc' } | { kind: 'none'; why: string };

/** Symbole FRED dostępne pod nazwami z TradingView. */
export const FRED_ALIASES: Record<string, [string, string]> = {
  SPX: ['SP500', 'S&P 500'],
  SP500: ['SP500', 'S&P 500'],
  NDX: ['NASDAQ100', 'Nasdaq 100'],
  NASDAQ: ['NASDAQCOM', 'Nasdaq Composite'],
  IXIC: ['NASDAQCOM', 'Nasdaq Composite'],
  DJI: ['DJIA', 'Dow Jones'],
  VIX: ['VIXCLS', 'VIX'],
  UNRATE: ['UNRATE', 'Stopa bezrobocia USA'],
  USINTR: ['DFF', 'Stopa Fed (efektywna)'],
  FEDFUNDS: ['DFF', 'Stopa Fed (efektywna)'],
  USIRYY: ['CPIAUCSL', 'Inflacja CPI r/r (%)'],
  CPI: ['CPIAUCSL', 'CPI (indeks)'],
  WM2NS: ['WM2NS', 'M2 tygodniowa'],
  M2: ['M2SL', 'M2'],
  US10Y: ['DGS10', 'Rentowność 10Y'],
  US02Y: ['DGS2', 'Rentowność 2Y'],
  US2Y: ['DGS2', 'Rentowność 2Y'],
  US30Y: ['DGS30', 'Rentowność 30Y'],
  DXY: ['DTWEXBGS', 'Dolar: szeroki indeks Fed (zamiennik DXY)'],
  UKOIL: ['DCOILBRENTEU', 'Ropa Brent'],
  USOIL: ['DCOILWTICO', 'Ropa WTI'],
  XCUUSD: ['PCOPPUSDM', 'Miedź (miesięcznie)'],
  COPPER: ['PCOPPUSDM', 'Miedź (miesięcznie)'],
  WALCL: ['WALCL', 'Bilans Fed'],
  RRP: ['RRPONTSYD', 'Reverse repo'],
  TGA: ['WTREGEN', 'Konto Skarbu (TGA)'],
  HY: ['BAMLH0A0HYM2', 'Spread HY'],
  T10Y2Y: ['T10Y2Y', 'Krzywa 10Y–2Y'],
};

const UNSUPPORTED: Record<string, string> = {
  'USDC.D': 'dominacja USDC',
  OTHERS: 'altcoiny poza top 10',
  RUT: 'Russell 2000',
};

export function resolveSymbol(raw: string): Source {
  const s = raw.replace(/^[A-Z_]+:/, '').replace(/\.P$/, '');
  if (raw.startsWith('FRED:')) return { kind: 'fred', id: s };
  if ((GLOBAL_IDS as readonly string[]).includes(s)) return { kind: 'global', id: s };
  if (UNSUPPORTED[s]) return { kind: 'none', why: `${s} (${UNSUPPORTED[s]}): brak darmowej historii` };
  if (s === 'BTCUSD' || s === 'BTCUSDT' || s === 'BTC') return { kind: 'btc' };
  if (s === 'XAUUSD' || s === 'GOLD' || s === 'PAXG') return { kind: 'binance', symbol: 'PAXGUSDT' };
  if (FRED_ALIASES[s]) return { kind: 'fred', id: FRED_ALIASES[s][0], yoy: s === 'USIRYY' };
  const m = /^([A-Z0-9]{2,10}?)(USDT|USD|BTC|ETH|BNB|FDUSD|USDC)$/.exec(s);
  if (m) return { kind: 'binance', symbol: m[2] === 'USD' ? `${m[1]}USDT` : s };
  // samo „ETH”, „SOL”… = para do USDT
  if (/^[A-Z0-9]{2,10}$/.test(s)) return { kind: 'binance', symbol: `${s}USDT` };
  return { kind: 'none', why: `${raw}: nieznany symbol` };
}

// ------------------------------------------------------------------ dane

interface Daily {
  /** dzień (UTC, północ) → [o, h, l, c] */
  map: Map<number, [number, number, number, number]>;
  days: number[];
}

const DAY = 86_400_000;
const dayOf = (t: number) => Math.floor(t / DAY) * DAY;
const CACHE_TTL = 3 * 3600_000;

function fromKlines(rows: Kline[]): Daily {
  const map = new Map<number, [number, number, number, number]>();
  for (const k of rows) map.set(dayOf(k[0]), [k[1], k[2], k[3], k[4]]);
  return { map, days: [...map.keys()].sort((a, b) => a - b) };
}

async function fredDaily(id: string, yoy: boolean): Promise<Daily> {
  const key = `cm_syn_fred_${id}`;
  let pts: Array<[number, number]> | null = null;
  try {
    const raw = localStorage.getItem(key);
    const c = raw ? (JSON.parse(raw) as { at: number; pts: Array<[number, number]> }) : null;
    if (c && Date.now() - c.at < CACHE_TTL) pts = c.pts;
  } catch {
    /* brak cache */
  }
  if (!pts) {
    const res = await fetchWithTimeout(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=2009-01-01`, 15000);
    pts = parseFredCsv(await res.text()) as Array<[number, number]>;
    if (!pts.length) throw new Error(`FRED ${id}: brak danych`);
    try {
      localStorage.setItem(key, JSON.stringify({ at: Date.now(), pts }));
    } catch {
      /* brak miejsca */
    }
  }
  let src = pts;
  if (yoy) {
    // inflacja r/r z indeksu miesięcznego
    src = pts
      .map(([t, v], i) => {
        const prev = pts!.slice(0, i).reverse().find(([u]) => t - u >= 360 * DAY);
        return prev ? ([t, (v / prev[1] - 1) * 100] as [number, number]) : null;
      })
      .filter((x): x is [number, number] => !!x);
  }
  const map = new Map<number, [number, number, number, number]>();
  for (const [t, v] of src) map.set(dayOf(t), [v, v, v, v]);
  return { map, days: [...map.keys()].sort((a, b) => a - b) };
}

async function loadSymbol(raw: string, btcDaily: () => Kline[]): Promise<Daily> {
  const src = resolveSymbol(raw);
  if (src.kind === 'none') throw new Error(src.why);
  if (src.kind === 'btc') {
    const d = btcDaily();
    if (d.length) return fromKlines(d);
    return fromKlines(await klinesPaged('BTCUSDT', '1d', 4));
  }
  if (src.kind === 'fred') return fredDaily(src.id, !!src.yoy);
  if (src.kind === 'global') {
    const rows = globalSeries(src.id, await loadGlobalRows());
    if (!rows.length) throw new Error(`${src.id}: CoinMarketCap nie odpowiada`);
    return fromKlines(rows);
  }
  const key = `cm_syn_bn_${src.symbol}`;
  try {
    const raw2 = localStorage.getItem(key);
    const c = raw2 ? (JSON.parse(raw2) as { at: number; rows: Kline[] }) : null;
    if (c && Date.now() - c.at < 30 * 60_000) return fromKlines(c.rows);
  } catch {
    /* brak cache */
  }
  const rows = await klinesPaged(src.symbol, '1d', 4);
  if (!rows.length) throw new Error(`${raw}: Binance nie ma pary ${src.symbol}`);
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), rows }));
  } catch {
    /* brak miejsca */
  }
  return fromKlines(rows);
}

/**
 * Łączy serie na wspólnej osi dni. Siatka: dni serii o najgęstszych danych (zwykle krypto),
 * od dnia, w którym wszystkie serie mają już wartość. Rzadsze serie (tygodniowe, miesięczne,
 * dni bez sesji giełdowej) są przenoszone do przodu (ostatnia znana wartość), jak w TradingView.
 */
export function combine(node: Node, series: Record<string, Daily>): Kline[] {
  const names = Object.keys(series);
  if (!names.length) return [];
  const grid = names.map((n) => series[n]).sort((a, b) => b.days.length - a.days.length)[0].days;
  const start = Math.max(...names.map((n) => series[n].days[0] ?? Infinity));
  const idx: Record<string, number> = Object.fromEntries(names.map((n) => [n, -1]));
  const out: Kline[] = [];
  for (const d of grid) {
    if (d < start) continue;
    const cur: Record<string, [number, number, number, number]> = {};
    let ok = true;
    for (const n of names) {
      const s = series[n];
      while (idx[n] + 1 < s.days.length && s.days[idx[n] + 1] <= d) idx[n]++;
      const v = idx[n] >= 0 ? s.map.get(s.days[idx[n]]) : undefined;
      if (!v) {
        ok = false;
        break;
      }
      // seria bez świecy tego dnia: płaska świeca z ostatniego zamknięcia
      cur[n] = s.days[idx[n]] === d ? v : [v[3], v[3], v[3], v[3]];
    }
    if (!ok) continue;
    const f = [0, 1, 2, 3].map((j) => evalNode(node, (sym) => cur[sym][j]));
    if (!f.every(Number.isFinite)) continue;
    out.push([d, f[0], Math.max(...f), Math.min(...f), f[3], 0]);
  }
  return out;
}

export function weeklyFromDaily(rows: Kline[]): Kline[] {
  const out: Kline[] = [];
  let cur: Kline | null = null;
  for (const k of rows) {
    const d = new Date(k[0]);
    const wk = k[0] - ((d.getUTCDay() + 6) % 7) * DAY;
    if (!cur || cur[0] !== wk) {
      if (cur) out.push(cur);
      cur = [wk, k[1], k[2], k[3], k[4], k[5]];
    } else {
      cur[2] = Math.max(cur[2], k[2]);
      cur[3] = Math.min(cur[3], k[3]);
      cur[4] = k[4];
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Świece wzoru dla interwału 1D/1W/1M (dane dzienne). */
export async function loadSynthetic(formula: string, tf: string, btcDaily: () => Kline[]): Promise<{ rows: Kline[]; note: string }> {
  const node = parseFormula(formula);
  const syms = [...symbolsOf(node)];
  if (!syms.length) throw new Error('Wzór nie zawiera żadnego symbolu.');
  const loaded = await Promise.all(syms.map(async (s) => [s, await loadSymbol(s, btcDaily)] as const));
  const series = Object.fromEntries(loaded);
  const daily = combine(node, series);
  const src = syms
    .map((s) => {
      const r = resolveSymbol(s);
      return r.kind === 'fred' ? `${s}=FRED ${r.id}${r.yoy ? ' r/r' : ''}` : r.kind === 'binance' ? `${s}=Binance ${r.symbol}` : r.kind === 'btc' ? `${s}=BTC/USD` : r.kind === 'global' ? `${s}=CoinMarketCap` : s;
    })
    .join(', ');
  const rows = tf === '1W' ? weeklyFromDaily(daily) : ['1M', '3M', '6M', '12M'].includes(tf) ? monthlyFromDaily(daily) : daily;
  const note = `${src}${['1D', '1W', '1M'].includes(tf) ? '' : ` · wzory działają na 1D, 1T i 1M (pokazuję ${['3M', '6M', '12M'].includes(tf) ? '1M' : '1D'})`}`;
  return { rows, note };
}

export const SYN_EXAMPLES = ['SPX/UNRATE', 'XAUUSD/XCUUSD', 'BTCUSD*NDX*WM2NS/(US10Y*DXY)', 'BTCUSD/SPX', 'ETHUSD/BTCUSD', 'BTCUSD/XAUUSD', 'SPX/WM2NS', 'US10Y-US02Y', 'UKOIL/XAUUSD', '(SOLUSD+ETHUSD)/BTCUSD'];
