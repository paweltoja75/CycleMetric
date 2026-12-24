/**
 * Opcje BTC z publicznego API Deribit (bez klucza):
 * - DVOL: indeks zmienności implikowanej 30 dni (jak VIX dla BTC), historia dzienna od 03.2021,
 * - wygasania: otwarte pozycje (open interest) wszystkich opcji zgrupowane po dacie wygaśnięcia,
 *   z proporcją put/call i „max pain” (cena, przy której kupujący opcje tracą najwięcej).
 * Cache: DVOL 6 h, opcje 1 h. Przy błędzie zostaje ostatni zapis.
 */
import type { Point } from '../math/stats';
import { fetchWithTimeout } from './dataClient';

const API = 'https://www.deribit.com/api/v2/public';
const DVOL_KEY = 'cm_dvol_v1';
const OPT_KEY = 'cm_opt_v1';
export const DVOL_START = Date.UTC(2021, 2, 24);

export interface DvolCache { at: number; pts: Point[] }

/** Odpowiedź get_volatility_index_data: result.data = [[czas, open, high, low, close], …]. */
export function parseDvol(j: unknown): { pts: Point[]; continuation: number | null } {
  const r = (j as { result?: { data?: unknown[]; continuation?: number | null } })?.result;
  const rows = Array.isArray(r?.data) ? r!.data : [];
  const pts = rows
    .map((x) => (Array.isArray(x) ? ([Number(x[0]), Number(x[4] ?? x[1])] as Point) : null))
    .filter((p): p is Point => !!p && p[0] > 0 && Number.isFinite(p[1]) && p[1] > 0);
  // dokumentacja pokazuje przykład w ułamkach (0,21), API zwraca punkty procentowe (np. 45); ujednolicamy do %
  const mid = pts.length ? [...pts.map((p) => p[1])].sort((a, b) => a - b)[pts.length >> 1] : 0;
  const out = mid > 0 && mid < 3 ? pts.map(([t, v]) => [t, v * 100] as Point) : pts;
  const c = r?.continuation;
  return { pts: out, continuation: typeof c === 'number' && c > 0 ? c : null };
}

/** Łączy paczki, usuwa duplikaty dni i sortuje rosnąco. */
export function mergePts(...lists: Point[][]): Point[] {
  const m = new Map<number, number>();
  for (const l of lists) for (const [t, v] of l) m.set(Math.floor(t / 86_400_000) * 86_400_000, v);
  return [...m.entries()].sort((a, b) => a[0] - b[0]) as Point[];
}

function read<T>(k: string): T | null {
  try {
    const r = localStorage.getItem(k);
    return r ? (JSON.parse(r) as T) : null;
  } catch {
    return null;
  }
}
function write(k: string, v: unknown): void {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* brak miejsca */
  }
}

export const cachedDvol = (): DvolCache | null => read<DvolCache>(DVOL_KEY);

export async function loadDvol(force = false): Promise<DvolCache | null> {
  const c = cachedDvol();
  if (!force && c && Date.now() - c.at < 6 * 3600_000) return c;
  try {
    const now = Date.now();
    // dociągamy tylko brakujący koniec, a za pierwszym razem całą historię (paczkami wstecz)
    const from = c?.pts.length ? c.pts[c.pts.length - 1][0] - 3 * 86_400_000 : DVOL_START;
    let end = now;
    const parts: Point[][] = [];
    for (let guard = 0; guard < 8; guard++) {
      const url = `${API}/get_volatility_index_data?currency=BTC&start_timestamp=${from}&end_timestamp=${end}&resolution=1D`;
      const r = parseDvol(await (await fetchWithTimeout(url, 12000)).json());
      parts.push(r.pts);
      if (!r.continuation || r.continuation <= from || r.continuation >= end) break;
      end = r.continuation;
    }
    const pts = mergePts(c?.pts ?? [], ...parts);
    if (!pts.length) return c;
    const d = { at: now, pts };
    write(DVOL_KEY, d);
    return d;
  } catch {
    return c;
  }
}

// ---------------------------------------------------------------- wygasania

const MON: Record<string, number> = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };

/** „BTC-27DEC26-100000-C” → wygaśnięcie (08:00 UTC), strike i typ. */
export function parseInstrument(name: string): { exp: number; strike: number; type: 'C' | 'P' } | null {
  const m = /^BTC-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:d\d+)?)-([CP])$/.exec(name);
  if (!m || MON[m[2]] == null) return null;
  return { exp: Date.UTC(2000 + +m[3], MON[m[2]], +m[1], 8), strike: Number(m[4].replace('d', '.')), type: m[5] as 'C' | 'P' };
}

export interface StrikeOi {
  strike: number;
  callOi: number;
  putOi: number;
}

export interface Expiry {
  exp: number;
  /** Otwarte pozycje w BTC (1 kontrakt = 1 BTC). */
  callOi: number;
  putOi: number;
  /** Wartość nominalna otwartych pozycji w USD. */
  notional: number;
  pcr: number | null;
  maxPain: number | null;
  /** Kwartalne (ostatni piątek marca, czerwca, września, grudnia) są zwykle największe. */
  quarterly: boolean;
  strikes: StrikeOi[];
}

export interface OptionsCache { at: number; index: number | null; expiries: Expiry[] }

/** Max pain: strike, przy którym łączna wartość wygasających opcji (dla kupujących) jest najmniejsza. */
export function maxPain(rows: Array<{ strike: number; type: 'C' | 'P'; oi: number }>): number | null {
  const strikes = [...new Set(rows.filter((r) => r.oi > 0).map((r) => r.strike))].sort((a, b) => a - b);
  if (!strikes.length) return null;
  let best: number | null = null;
  let bestV = Infinity;
  for (const k of strikes) {
    let v = 0;
    for (const r of rows) v += r.oi * (r.type === 'C' ? Math.max(0, k - r.strike) : Math.max(0, r.strike - k));
    if (v < bestV) { bestV = v; best = k; }
  }
  return best;
}

export function isQuarterly(t: number): boolean {
  const d = new Date(t);
  if (d.getUTCMonth() % 3 !== 2 || d.getUTCDay() !== 5) return false;
  return new Date(t + 7 * 86_400_000).getUTCMonth() !== d.getUTCMonth();
}

/** Odpowiedź get_book_summary_by_currency (kind=option) → lista wygasań od najbliższego. */
export function aggregateOptions(j: unknown, now = Date.now()): { index: number | null; expiries: Expiry[] } {
  const rows = (j as { result?: Array<{ instrument_name?: string; open_interest?: number; underlying_price?: number; estimated_delivery_price?: number }> })?.result;
  if (!Array.isArray(rows)) return { index: null, expiries: [] };
  const by = new Map<number, Array<{ strike: number; type: 'C' | 'P'; oi: number; px: number }>>();
  let index: number | null = null;
  for (const r of rows) {
    const p = parseInstrument(String(r.instrument_name ?? ''));
    const oi = Number(r.open_interest);
    if (!p || !(oi >= 0) || p.exp < now) continue;
    const px = Number(r.estimated_delivery_price ?? r.underlying_price) || 0;
    if (px > 0 && index == null) index = Number(r.estimated_delivery_price) || px;
    if (!by.has(p.exp)) by.set(p.exp, []);
    by.get(p.exp)!.push({ strike: p.strike, type: p.type, oi, px });
  }
  const expiries: Expiry[] = [...by.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([exp, l]) => {
      const callOi = l.filter((x) => x.type === 'C').reduce((s, x) => s + x.oi, 0);
      const putOi = l.filter((x) => x.type === 'P').reduce((s, x) => s + x.oi, 0);
      const px = l.find((x) => x.px > 0)?.px ?? index ?? 0;
      const strikeMap = new Map<number, { callOi: number; putOi: number }>();
      for (const x of l) {
        let sm = strikeMap.get(x.strike);
        if (!sm) { sm = { callOi: 0, putOi: 0 }; strikeMap.set(x.strike, sm); }
        if (x.type === 'C') sm.callOi += x.oi;
        else sm.putOi += x.oi;
      }
      const strikes = [...strikeMap.entries()].map(([strike, v]) => ({ strike, ...v })).sort((a, b) => a.strike - b.strike);
      return { exp, callOi, putOi, notional: (callOi + putOi) * px, pcr: callOi > 0 ? putOi / callOi : null, maxPain: maxPain(l), quarterly: isQuarterly(exp), strikes };
    })
    .filter((e) => e.callOi + e.putOi > 0);
  return { index, expiries };
}

export const cachedOptions = (): OptionsCache | null => read<OptionsCache>(OPT_KEY);

export async function loadOptions(force = false): Promise<OptionsCache | null> {
  const c = cachedOptions();
  if (!force && c && Date.now() - c.at < 3600_000) return c;
  try {
    const j = await (await fetchWithTimeout(`${API}/get_book_summary_by_currency?currency=BTC&kind=option`, 15000)).json();
    const a = aggregateOptions(j);
    if (!a.expiries.length) return c;
    const d = { at: Date.now(), ...a };
    write(OPT_KEY, d);
    return d;
  } catch {
    return c;
  }
}
