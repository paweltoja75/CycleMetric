/**
 * Rejestr transakcji Kuli Śnieżnej (realne wpisy, nie symulacja).
 * Koszt liczony metodą średniego kosztu: sprzedaż zmniejsza ilość i koszt proporcjonalnie,
 * a różnica między ceną sprzedaży a średnim kosztem to zysk zrealizowany.
 */
export interface LedgerEntry {
  id: string;
  /** data RRRR-MM-DD */
  d: string;
  a: string;
  side: 'buy' | 'sell';
  q: number;
  /** cena jednostkowa w USD */
  p: number;
  /** opłata w USD */
  fee?: number;
  note?: string;
}

export interface AssetSummary {
  a: string;
  qty: number;
  cost: number;
  avg: number | null;
  invested: number;
  realized: number;
  buys: number;
  sells: number;
  first: string;
}

export function summarize(entries: LedgerEntry[]): AssetSummary[] {
  const by = new Map<string, AssetSummary>();
  const sorted = [...entries].sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
  for (const e of sorted) {
    if (!(e.q > 0) || !(e.p >= 0)) continue;
    const s = by.get(e.a) ?? { a: e.a, qty: 0, cost: 0, avg: null, invested: 0, realized: 0, buys: 0, sells: 0, first: e.d };
    const fee = e.fee ?? 0;
    if (e.side === 'buy') {
      s.qty += e.q;
      s.cost += e.q * e.p + fee;
      s.invested += e.q * e.p + fee;
      s.buys++;
    } else {
      const q = Math.min(e.q, s.qty);
      const avg = s.qty > 0 ? s.cost / s.qty : 0;
      s.realized += q * e.p - q * avg - fee;
      s.cost -= q * avg;
      s.qty -= q;
      s.sells++;
    }
    s.avg = s.qty > 1e-12 ? s.cost / s.qty : null;
    by.set(e.a, s);
  }
  return [...by.values()];
}

/** Wartość pozycji w czasie dla jednego aktywa: [czas, wartość rynkowa, wpłacony koszt]. */
export function valueHistory(entries: LedgerEntry[], asset: string, closes: Array<[number, number]>): Array<[number, number, number]> {
  const es = entries.filter((e) => e.a === asset).sort((x, y) => (x.d < y.d ? -1 : 1));
  if (!es.length) return [];
  const start = Date.parse(es[0].d + 'T00:00:00Z');
  const out: Array<[number, number, number]> = [];
  let i = 0;
  let qty = 0;
  let cost = 0;
  for (const [t, c] of closes) {
    if (t < start) continue;
    while (i < es.length && Date.parse(es[i].d + 'T00:00:00Z') <= t) {
      const e = es[i++];
      if (e.side === 'buy') {
        qty += e.q;
        cost += e.q * e.p + (e.fee ?? 0);
      } else {
        const q = Math.min(e.q, qty);
        cost -= qty > 0 ? (cost / qty) * q : 0;
        qty -= q;
      }
    }
    out.push([t, qty * c, cost]);
  }
  return out;
}

export function toCsv(entries: LedgerEntry[]): string {
  const head = 'data;aktywo;typ;ilosc;cena_usd;oplata_usd;notatka';
  const q = (s: string) => '"' + s.replace(/"/g, '""') + '"';
  return [head, ...entries.map((e) => [e.d, e.a, e.side === 'buy' ? 'kupno' : 'sprzedaz', String(e.q).replace('.', ','), String(e.p).replace('.', ','), String(e.fee ?? 0).replace('.', ','), q(e.note ?? '')].join(';'))].join('\n');
}

/**
 * Import historii transakcji spot z Binance (eksport CSV).
 * Obsługiwane nagłówki:
 *  - „Date(UTC),Pair,Side,Price,Executed,Amount,Fee” (Executed np. „0.001BTC”),
 *  - „Date(UTC),Market,Type,Price,Amount,Total,Fee,Fee Coin”.
 * Bierzemy tylko pary z kwotowaniem w USD-stablecoinach (USDT, USDC, FDUSD, BUSD, USD),
 * bo rejestr liczy w USD. Pozostałe wiersze są pomijane i liczone w `skipped`.
 */
const QUOTES = ['FDUSD', 'USDT', 'USDC', 'BUSD', 'TUSD', 'USD'];

function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = '', q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if ((ch === ',' || ch === ';') && !q) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const numOf = (s: string | undefined): number => Number(String(s ?? '').replace(/[^0-9.eE+-]/g, ''));

export function parseBinanceCsv(text: string): { entries: LedgerEntry[]; skipped: number } {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { entries: [], skipped: 0 };
  const head = splitCsv(lines[0]).map((h) => h.toLowerCase());
  const col = (...names: string[]): number => head.findIndex((h) => names.some((n) => h.startsWith(n)));
  const iD = col('date'), iP = col('pair', 'market'), iS = col('side', 'type'), iPr = col('price');
  const iEx = col('executed'), iAm = col('amount'), iFee = col('fee');
  if (iD < 0 || iP < 0 || iS < 0 || iPr < 0) return { entries: [], skipped: lines.length - 1 };
  const entries: LedgerEntry[] = [];
  let skipped = 0;
  for (let k = 1; k < lines.length; k++) {
    const c = splitCsv(lines[k]);
    const pair = (c[iP] ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const quote = QUOTES.find((x) => pair.endsWith(x) && pair.length > x.length);
    const side = (c[iS] ?? '').toLowerCase();
    const price = numOf(c[iPr]);
    const qty = numOf(iEx >= 0 ? c[iEx] : c[iAm]);
    const d = (c[iD] ?? '').slice(0, 10);
    if (!quote || !(price > 0) || !(qty > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^(buy|sell)/.test(side)) {
      skipped++;
      continue;
    }
    const a = pair.slice(0, -quote.length);
    const feeRaw = iFee >= 0 ? c[iFee] ?? '' : '';
    const feeN = numOf(feeRaw);
    const feeCoin = feeRaw.replace(/[0-9.,\s]/g, '').toUpperCase() || (head.includes('fee coin') ? (c[head.indexOf('fee coin')] ?? '').toUpperCase() : '');
    const fee = feeN > 0 ? (QUOTES.includes(feeCoin) ? feeN : feeCoin === a ? feeN * price : 0) : 0;
    entries.push({ id: `bn${d}${k}${Math.round(price)}`, d, a, side: side.startsWith('buy') ? 'buy' : 'sell', q: qty, p: price, ...(fee ? { fee } : {}), note: 'Binance CSV' });
  }
  return { entries, skipped };
}

/** Klucz do pomijania duplikatów przy ponownym imporcie. */
export const entryKey = (e: LedgerEntry): string => `${e.d}|${e.a}|${e.side}|${e.q}|${e.p}`;

/** Otwarta partia zakupu (to, co z danego kupna jeszcze zostało po sprzedażach). */
export interface OpenLot {
  id: string;
  d: string;
  a: string;
  /** ilość, która z tej partii jeszcze została */
  q: number;
  /** cena zakupu za sztukę (USD, z opłatą rozłożoną na sztuki) */
  p: number;
  note?: string;
}

/**
 * Otwarte partie zakupów: każde kupno osobno, a sprzedaże zdejmują najstarsze partie (FIFO).
 * Służy do pokazania, które zakupy są dziś na plusie, a które pod kreską.
 */
export function openLots(entries: LedgerEntry[]): OpenLot[] {
  const sorted = [...entries].sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
  const lots: OpenLot[] = [];
  for (const e of sorted) {
    if (!(e.q > 0) || !(e.p >= 0)) continue;
    if (e.side === 'buy') {
      lots.push({ id: e.id, d: e.d, a: e.a, q: e.q, p: e.p + (e.fee ?? 0) / e.q, ...(e.note ? { note: e.note } : {}) });
    } else {
      let left = e.q;
      for (const l of lots) {
        if (left <= 1e-12) break;
        if (l.a !== e.a || l.q <= 1e-12) continue;
        const take = Math.min(l.q, left);
        l.q -= take;
        left -= take;
      }
    }
  }
  return lots.filter((l) => l.q > 1e-12);
}

export interface LotSplit {
  /** wartość rynkowa partii na plusie / na minusie */
  upVal: number;
  downVal: number;
  /** wynik (USD) partii na plusie / na minusie */
  upPnl: number;
  downPnl: number;
  upCount: number;
  downCount: number;
  /** udział wartości partii na plusie w wycenionej całości, 0–100; null gdy brak wyceny */
  upShare: number | null;
}

/** Jaka część rejestru jest dziś w zysku, a jaka pod kreską (po aktualnych cenach). */
export function lotSplit(lots: OpenLot[], price: (a: string) => number | null): LotSplit {
  const s: LotSplit = { upVal: 0, downVal: 0, upPnl: 0, downPnl: 0, upCount: 0, downCount: 0, upShare: null };
  for (const l of lots) {
    const px = price(l.a);
    if (px == null) continue;
    const val = l.q * px;
    const pnl = val - l.q * l.p;
    if (px >= l.p) {
      s.upVal += val;
      s.upPnl += pnl;
      s.upCount++;
    } else {
      s.downVal += val;
      s.downPnl += pnl;
      s.downCount++;
    }
  }
  const tot = s.upVal + s.downVal;
  s.upShare = tot > 0 ? (s.upVal / tot) * 100 : null;
  return s;
}

/**
 * Dopisanie zakupu do pozycji w Kuli Śnieżnej: nowa ilość i średnia ważona cena.
 * Gdy dotychczasowa ilość nie ma ceny zakupu, średniej nie da się policzyć (zostaje bez ceny),
 * chyba że pozycja była pusta.
 */
export function addBuyToHolding(h: { a: number; c?: number }, q: number, p: number): { a: number; c?: number } {
  const a = (h.a > 0 ? h.a : 0) + q;
  if (!(h.a > 0)) return { a, c: p };
  if (!(h.c && h.c > 0)) return { a };
  return { a, c: (h.a * h.c + q * p) / a };
}

/**
 * Wartość całego portfela z rejestru w czasie (dzień po dniu, UTC):
 * [czas, wartość rynkowa wszystkich aktywów, wpłacony kapitał netto].
 * Ceny aktywów są przenoszone do przodu, gdy w danym dniu brakuje świecy.
 * Aktywo bez żadnej ceny z historii jest liczone po koszcie zakupu (nie zero).
 */
export function portfolioHistory(entries: LedgerEntry[], closes: Record<string, Array<[number, number]>>, now = Date.now()): Array<[number, number, number]> {
  const DAY = 86_400_000;
  const es = [...entries].filter((e) => e.q > 0 && e.p >= 0).sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
  if (!es.length) return [];
  const start = Date.parse(es[0].d + 'T00:00:00Z');
  const end = Math.floor(now / DAY) * DAY;
  const qty: Record<string, number> = {};
  const cost: Record<string, number> = {};
  const last: Record<string, number> = {};
  const ptr: Record<string, number> = {};
  let i = 0;
  const out: Array<[number, number, number]> = [];
  for (let t = start; t <= end; t += DAY) {
    while (i < es.length && Date.parse(es[i].d + 'T00:00:00Z') <= t) {
      const e = es[i++];
      const a = e.a;
      qty[a] ??= 0;
      cost[a] ??= 0;
      if (e.side === 'buy') {
        qty[a] += e.q;
        cost[a] += e.q * e.p + (e.fee ?? 0);
      } else {
        const q = Math.min(e.q, qty[a]);
        cost[a] -= qty[a] > 0 ? (cost[a] / qty[a]) * q : 0;
        qty[a] -= q;
      }
      if (last[a] == null || !closes[a]?.length) last[a] = e.p;
    }
    let val = 0;
    let inv = 0;
    for (const a of Object.keys(qty)) {
      const c = closes[a] ?? [];
      let k = ptr[a] ?? 0;
      while (k < c.length && c[k][0] < t + DAY) last[a] = c[k++][1];
      ptr[a] = k;
      val += qty[a] * (last[a] ?? 0);
      inv += cost[a];
    }
    out.push([t, val, inv]);
  }
  return out;
}

/**
 * Średnia krocząca wartości z pasem ±k odchyleń standardowych (okno w dniach).
 * Na początku historii okno rośnie od 7 punktów, żeby linia nie zaczynała się dopiero po N dniach.
 */
export function valueBand(pts: Array<[number, number]>, win: number, k = 1): { mid: Array<[number, number]>; lo: Array<[number, number]>; hi: Array<[number, number]> } {
  const mid: Array<[number, number]> = [];
  const lo: Array<[number, number]> = [];
  const hi: Array<[number, number]> = [];
  let s = 0;
  let s2 = 0;
  for (let i = 0; i < pts.length; i++) {
    s += pts[i][1];
    s2 += pts[i][1] ** 2;
    if (i >= win) {
      s -= pts[i - win][1];
      s2 -= pts[i - win][1] ** 2;
    }
    const n = Math.min(i + 1, win);
    if (n < Math.min(7, win)) continue;
    const m = s / n;
    const sd = Math.sqrt(Math.max(0, s2 / n - m * m));
    mid.push([pts[i][0], m]);
    lo.push([pts[i][0], Math.max(0, m - k * sd)]);
    hi.push([pts[i][0], m + k * sd]);
  }
  return { mid, lo, hi };
}
