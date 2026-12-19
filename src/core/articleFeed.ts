/**
 * Artykuły analityków i dzienny przegląd newsów z drugiego automatu (GitHub Actions + Groq,
 * docs/artykuly/feed.json). Osobny od automatu YouTube; trafia do tej samej skrzynki Wiadomości,
 * a sugestie do wspólnej listy Akceptuj/Odrzuć. Bez klucza, wynik w pamięci telefonu.
 */
import { fetchWithTimeout } from './dataClient';
import { type Episode } from './cowenFeed';

export const ART_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/artykuly/feed.json';
const KEY = 'cm_art_v1';
const TTL = 30 * 60_000;

export interface ArtCache { at: number; items: Episode[] }

export function parseArticles(j: unknown): Episode[] {
  const a = (j as { articles?: unknown[] })?.articles;
  if (!Array.isArray(a)) return [];
  return a.filter((e): e is Episode => !!e && typeof (e as Episode).id === 'string' && typeof (e as Episode).title === 'string')
    .map((e) => ({ ...e, kind: e.kind === 'digest' ? 'digest' : 'art', thumb: '', url: typeof e.url === 'string' ? e.url : '' }));
}

export function cachedArticles(): ArtCache | null {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') as ArtCache | null; } catch { return null; }
}

export async function loadArticles(force = false): Promise<ArtCache> {
  const c = cachedArticles();
  if (c && !force && Date.now() - c.at < TTL) return c;
  try {
    const items = parseArticles(await fetchWithTimeout(ART_URL + '?t=' + (force ? Date.now() : Math.floor(Date.now() / TTL)), 12000).then((x) => x.json()));
    const out = { at: Date.now(), items };
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* pełna pamięć */ }
    return out;
  } catch (e) {
    if (c) return c;
    throw e;
  }
}

/* ---------- Lista źródeł automatu (docs/artykuly/zrodla.json); zmiany przez zgłoszenie na GitHubie ---------- */
export const SRC_URL = 'https://raw.githubusercontent.com/paweltoja75/CycleMetric/main/docs/artykuly/zrodla.json';
export const SRC_EDIT_URL = 'https://github.com/paweltoja75/CycleMetric/edit/main/docs/artykuly/zrodla.json';
export interface ArtSource { name: string; typ: 'analiza' | 'news'; rss?: string; strona?: string; wlaczone?: boolean }
const SKEY = 'cm_art_src';

export function parseSources(j: unknown): ArtSource[] {
  const a = (j as { zrodla?: unknown[] })?.zrodla;
  if (!Array.isArray(a)) return [];
  return a.filter((s): s is ArtSource => !!s && typeof (s as ArtSource).name === 'string' && (typeof (s as ArtSource).rss === 'string' || typeof (s as ArtSource).strona === 'string') && (s as ArtSource).wlaczone !== false)
    .map((s) => ({ ...s, typ: s.typ === 'news' ? 'news' : 'analiza' }));
}

export function cachedSources(): ArtSource[] {
  try { return JSON.parse(localStorage.getItem(SKEY) || '[]') as ArtSource[]; } catch { return []; }
}

export async function loadSources(): Promise<ArtSource[]> {
  const list = parseSources(await fetchWithTimeout(SRC_URL + '?t=' + Math.floor(Date.now() / TTL), 8000).then((x) => x.json()));
  try { localStorage.setItem(SKEY, JSON.stringify(list)); } catch { /* pełna pamięć */ }
  return list;
}

/** Zgłoszenie, które workflow „Źródła automatu artykułów” zamienia na zmianę w zrodla.json. */
export function sourceIssue(op: '+' | '-', arg: string, typ: 'analiza' | 'news' = 'analiza'): string {
  const title = (op === '+' ? `[źródło+] ${typ} ${arg.trim()}` : `[źródło-] ${arg.trim()}`).slice(0, 200);
  const body = op === '+'
    ? 'Dodaj to źródło do automatu artykułów. Automat sam znajdzie kanał RSS strony.'
    : 'Usuń to źródło z automatu artykułów.';
  return `https://github.com/paweltoja75/CycleMetric/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body + '\n\n_Z aplikacji CycleMetric (Wiadomości → Artykuły). Kliknij „Create”, resztę zrobi automat._')}`;
}
