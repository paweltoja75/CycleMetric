/**
 * Najnowsze wiadomości o Bitcoinie i kryptowalutach do znacznika ⚡ na wykresach.
 * Źródła darmowe, bez klucza:
 *  - GDELT DOC 2.0 (lista artykułów z prasy światowej, po polsku albo angielsku),
 *  - kanały RSS serwisów kryptowalutowych (zapas, gdy GDELT jest przeciążony).
 * Wynik trzymamy w pamięci telefonu i odświeżamy co kilkanaście minut.
 */
import { fetchWithTimeout } from './dataClient';

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  /** czas publikacji (ms UTC) */
  t: number;
  /** nazwa serwisu, np. Cryps.pl */
  src: string;
}

export interface NewsCache {
  at: number;
  lang: string;
  items: NewsItem[];
}

const KEY = 'cm_news_v1';
export const NEWS_TTL = 15 * 60_000;
const MAX_ITEMS = 40;
const MAX_AGE = 7 * 86_400_000;

export const RSS_FEEDS: Record<string, Array<[string, string]>> = {
  pl: [
    ['Cryps.pl', 'https://cryps.pl/feed/'],
    ['Bitcoin.pl', 'https://bitcoin.pl/feed/'],
  ],
  en: [
    ['Cointelegraph', 'https://cointelegraph.com/rss'],
    ['CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'],
  ],
};

const gdeltUrl = (lang: string): string =>
  `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(
    lang === 'en' ? '(bitcoin OR crypto OR cryptocurrency) sourcelang:english' : '(bitcoin OR kryptowaluty OR kryptowaluta) sourcelang:polish',
  )}&mode=artlist&format=json&maxrecords=50&sort=datedesc&timespan=3d`;

const unxml = (s: string): string =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const prettyDomain = (d: string): string => {
  const h = d.replace(/^www\./, '');
  return h.charAt(0).toUpperCase() + h.slice(1);
};

/** GDELT „seendate”: 20261218T143000Z. */
function gdeltTime(s: string): number {
  const m = s.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN;
}

export function parseGdeltArticles(json: unknown): NewsItem[] {
  const arts = (json as { articles?: unknown[] })?.articles;
  if (!Array.isArray(arts)) return [];
  const out: NewsItem[] = [];
  for (const a of arts as Array<Record<string, unknown>>) {
    const url = typeof a.url === 'string' ? a.url : '';
    const title = typeof a.title === 'string' ? unxml(a.title) : '';
    const t = gdeltTime(String(a.seendate ?? ''));
    if (!/^https?:\/\//.test(url) || !title || !Number.isFinite(t)) continue;
    out.push({ id: url, title, url, t, src: prettyDomain(String(a.domain ?? new URL(url).hostname)) });
  }
  return out;
}

/** Prosty czytnik RSS 2.0 i Atom (bez DOMParser, działa też w testach). */
export function parseRss(xml: string, src: string): NewsItem[] {
  const out: NewsItem[] = [];
  const blocks = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g), ...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/g)];
  for (const m of blocks) {
    const e = m[1];
    const title = unxml(e.match(/<title\b[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '');
    const link = unxml(e.match(/<link\b[^>]*>([\s\S]*?)<\/link>/)?.[1] ?? '') || (e.match(/<link\b[^>]*href="([^"]+)"/)?.[1] ?? '');
    const date = e.match(/<(?:pubDate|published|updated|dc:date)>([^<]+)</)?.[1] ?? '';
    const t = Date.parse(date.trim());
    if (!title || !/^https?:\/\//.test(link) || !Number.isFinite(t)) continue;
    out.push({ id: link, title, url: link, t, src });
  }
  return out;
}

const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Łączy źródła: bez powtórek (ten sam adres albo tytuł), od najnowszych, najwyżej 7 dni wstecz. */
export function mergeNews(lists: NewsItem[][], now = Date.now()): NewsItem[] {
  const seenUrl = new Set<string>();
  const seenTitle = new Set<string>();
  const all = lists.flat().filter((n) => n.t <= now + 3600_000 && now - n.t <= MAX_AGE).sort((a, b) => b.t - a.t);
  const out: NewsItem[] = [];
  for (const n of all) {
    const k = norm(n.title);
    if (seenUrl.has(n.url) || seenTitle.has(k)) continue;
    seenUrl.add(n.url);
    seenTitle.add(k);
    out.push(n);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

export function cachedNews(): NewsCache | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null') as NewsCache | null;
    return c && Array.isArray(c.items) ? c : null;
  } catch {
    return null;
  }
}

const appLang = (): string => {
  try {
    return JSON.parse(localStorage.getItem('cm_lang') ?? '"pl"') === 'en' ? 'en' : 'pl';
  } catch {
    return 'pl';
  }
};

let inflight: Promise<NewsCache | null> | null = null;

/** Pobiera wiadomości (z pamięci, gdy świeże). Błąd sieci zostawia poprzednią listę. */
export function loadNews(force = false): Promise<NewsCache | null> {
  const lang = appLang();
  const c = cachedNews();
  if (!force && c && c.lang === lang && Date.now() - c.at < NEWS_TTL) return Promise.resolve(c);
  if (inflight) return inflight;
  inflight = (async () => {
    const lists: NewsItem[][] = [];
    const tasks: Array<Promise<void>> = [
      fetchWithTimeout(gdeltUrl(lang), 15000)
        .then((r) => r.json())
        .then((j) => void lists.push(parseGdeltArticles(j)))
        .catch(() => undefined),
      ...(RSS_FEEDS[lang] ?? []).map(([src, url]) =>
        fetchWithTimeout(url, 10000)
          .then((r) => r.text())
          .then((x) => void lists.push(parseRss(x, src)))
          .catch(() => undefined),
      ),
    ];
    await Promise.all(tasks);
    const items = mergeNews(lists);
    if (!items.length) return c;
    const d: NewsCache = { at: Date.now(), lang, items };
    try {
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch {
      /* brak miejsca */
    }
    return d;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
