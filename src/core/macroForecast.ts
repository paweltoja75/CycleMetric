/**
 * Prognozy rynku (konsensus) do kalendarza makro. Zbiera je automat w GitHub Actions
 * (scripts/makro/prognozy.py → docs/makro/prognozy.json), aplikacja tylko czyta gotowy plik.
 */
import { fetchWithTimeout } from './dataClient';

const URL_ = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/makro/prognozy.json';
const KEY = 'cm_macro_fc_v1';
const TTL = 3 * 3600_000;

/** f = prognoza, p = poprzedni odczyt, u = jednostka ('mm' = zmiana m/m w %, reszta jak na ekranie). */
export interface FeedItem { f: number | null; p: number | null; u: 'yy' | 'mm' | 'tys' | 'mln' | 'pct' }
type Items = Record<string, FeedItem>;

let mem: { at: number; items: Items } | null = null;

export function parseFeed(j: unknown): Items {
  const src = (j as { items?: Record<string, Partial<FeedItem>> })?.items;
  const out: Items = {};
  const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  for (const [id, v] of Object.entries(src ?? {})) {
    if (v && ['yy', 'mm', 'tys', 'mln', 'pct'].includes(v.u ?? '')) out[id] = { f: num(v.f), p: num(v.p), u: v.u! };
  }
  return out;
}

function cached(): { at: number; items: Items } | null {
  if (mem) return mem;
  try { mem = JSON.parse(localStorage.getItem(KEY) || 'null') as typeof mem; } catch { /* brak */ }
  return mem;
}

export const feedForecast = (id: string): FeedItem | null => cached()?.items[id] ?? null;

/** true = przyszło coś nowego. Brak sieci albo pliku: zostaje to, co było. */
export async function loadForecasts(): Promise<boolean> {
  const c = cached();
  if (c && Date.now() - c.at < TTL) return false;
  try {
    const items = parseFeed(await fetchWithTimeout(`${URL_}?t=${Math.floor(Date.now() / TTL)}`, 10000).then((r) => r.json()));
    mem = { at: Date.now(), items };
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* brak miejsca */ }
    return true;
  } catch {
    return false;
  }
}
