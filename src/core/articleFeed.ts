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
    const items = parseArticles(await fetchWithTimeout(ART_URL + '?t=' + Math.floor(Date.now() / TTL), 12000).then((x) => x.json()));
    const out = { at: Date.now(), items };
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* pełna pamięć */ }
    return out;
  } catch (e) {
    if (c) return c;
    throw e;
  }
}
