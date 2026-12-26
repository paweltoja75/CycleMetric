/**
 * Zakładka „Badania” (Saz, 26.12.2026): skąd bierze się zależność, o której ktoś mówi w filmie albo artykule.
 * Automat badań (GitHub Actions + OpenRouter, docs/badania) szuka przyczyn, kontrtezy i prac naukowych;
 * tu tylko odczyt gotowego feedu. Sugestie trafiają do wspólnej listy Akceptuj/Odrzuć.
 */
import { fetchWithTimeout } from './dataClient';
import { type Episode } from './cowenFeed';

export const RES_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/badania/feed.json';
const KEY = 'cm_bad_v1';
const TTL = 30 * 60_000;

/** Czego dotyczyło badanie: wynik o akcjach nie jest wynikiem o Bitcoinie. */
export type Scope = 'bitcoin' | 'akcje' | 'ludzie' | 'inne';
export interface Paper {
  t: string; url: string; rok?: number | null; cyt?: number | null; gdzie?: string; preprint?: boolean;
  dotyczy?: Scope; wynik: string; cytat?: string; strona?: 'za' | 'przeciw';
  /** nowe badania: po co to komuś, kto śledzi cykle, i kto ostatnio o tym mówił */
  po_co?: string; mowi?: string;
}
/** Stan liczy skrypt z liczby prac za i przeciw, nie model. */
export type CauseState = 'za' | 'przeciw' | 'spor' | 'brak';
export interface Cause { n: string; m: string; stan: CauseState; prace: Paper[] }
export interface Research extends Episode {
  rodzaj: 'zal' | 'nowe';
  zrodlo?: { t: string; ch?: string; url?: string; teza?: string };
  przyczyny: Cause[]; kontrteza?: Cause; wniosek?: string; ukryte?: string;
  nowe: Paper[];
}
export interface ResCache { at: number; items: Research[] }

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});
const papers = (x: unknown): Paper[] => (Array.isArray(x) ? x.filter((p): p is Paper => typeof obj(p).t === 'string' && typeof obj(p).wynik === 'string' && /^https:\/\//.test(String(obj(p).url))) : []);
const cause = (x: unknown): Cause | null => {
  const c = obj(x);
  if (typeof c.n !== 'string') return null;
  const stan = (['za', 'przeciw', 'spor'] as const).find((s) => s === c.stan) ?? 'brak';
  return { n: c.n, m: typeof c.m === 'string' ? c.m : '', stan, prace: papers(c.prace) };
};

export function parseResearch(j: unknown): Research[] {
  const a = obj(j).badania;
  if (!Array.isArray(a)) return [];
  return a.map(obj).filter((e) => typeof e.id === 'string' && typeof e.title === 'string' && typeof e.date === 'string').map((e) => ({
    ...(e as unknown as Research), kind: 'bad', thumb: '', url: typeof e.url === 'string' ? e.url : '', rodzaj: e.rodzaj === 'nowe' ? 'nowe' : 'zal',
    przyczyny: (Array.isArray(e.przyczyny) ? e.przyczyny : []).map(cause).filter((c): c is Cause => !!c), kontrteza: cause(e.kontrteza) ?? undefined, nowe: papers(e.nowe),
  }));
}

export function cachedResearch(): ResCache | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as ResCache | null; } catch { return null; }
}

export async function loadResearch(force = false): Promise<ResCache> {
  const c = cachedResearch();
  if (c && !force && Date.now() - c.at < TTL) return c;
  try {
    const items = parseResearch(await fetchWithTimeout(RES_URL + '?t=' + (force ? Date.now() : Math.floor(Date.now() / TTL)), 12000).then((x) => x.json()));
    const out = { at: Date.now(), items };
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* pełna pamięć */ }
    return out;
  } catch (e) {
    if (c) return c;
    throw e;
  }
}
