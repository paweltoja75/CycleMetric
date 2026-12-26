import { fetchWithTimeout } from './dataClient';
import type { Point } from '../math/stats';

/**
 * „Ulica”: czy zwykli ludzie interesują się kryptowalutami i jak media o nich piszą.
 * Źródła darmowe, bez klucza:
 *  - YouTube: publiczny kanał RSS każdego kanału (15 ostatnich filmów z liczbą wyświetleń),
 *  - GDELT DOC 2.0: ile światowych artykułów prasowych wspomina Bitcoin i jaki mają ton (3 miesiące).
 * Wyświetlenia YouTube to tylko stan „na dziś”, więc codziennie zapisujemy odczyt lokalnie i z tego rośnie historia.
 */

export interface Channel { id: string; name: string }

/** Najpopularniejsze anglojęzyczne kanały o krypto, aktywne w 12.2026 (sprawdzone kanały RSS). */
export const CHANNELS: Channel[] = [
  { id: 'UCqK_GSMbpiV8spgD3ZGloSw', name: 'Coin Bureau' },
  { id: 'UCbLhGKVY-bJPcawebgtNfbw', name: 'Altcoin Daily' },
  { id: 'UCN9Nj4tjXbVTLYWN0EKly_Q', name: 'Crypto Banter' },
  { id: 'UCl2oCaw8hdR_kbqyqd2klIA', name: 'Lark Davis' },
  { id: 'UCCatR7nWbYrkVXdxXb4cGXw', name: 'DataDash' },
  { id: 'UClgJyzwGs-GyaNxUHcLZrkg', name: 'InvestAnswers' },
  { id: 'UCAl9Ld79qaZxp9JzEOwd3aA', name: 'Bankless' },
  { id: 'UCevXpeL8cNyAnww-NqJ4m2w', name: 'Anthony Pompliano' },
  { id: 'UCRvqjQPSeaWn-uEx-w0XOIg', name: 'Benjamin Cowen' },
  { id: 'UCjemQfjaXAzA-95RKoy9n_g', name: 'Discover Crypto' },
];

export interface Video { id: string; ch: string; title: string; t: number; views: number; short: boolean }

const unxml = (s: string): string =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Czyta kanał RSS YouTube (bez DOMParser, działa też w testach). */
export function parseYtFeed(xml: string, ch: string): Video[] {
  const out: Video[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = e.match(/<yt:videoId>([^<]+)/)?.[1];
    const title = e.match(/<title>([^<]*)/)?.[1] ?? '';
    const pub = e.match(/<published>([^<]+)/)?.[1];
    const views = Number(e.match(/views="(\d+)"/)?.[1]);
    if (!id || !pub || !Number.isFinite(views)) continue;
    out.push({ id, ch, title: unxml(title), t: Date.parse(pub), views, short: /\/shorts\//.test(e) });
  }
  return out;
}

/** Punkt GDELT: data (UTC, początek dnia) i wartość. */
export function parseGdelt(json: unknown): Point[] {
  const tl = (json as { timeline?: Array<{ data?: Array<{ date: string; value: number }> }> })?.timeline?.[0]?.data ?? [];
  const out: Point[] = [];
  for (const d of tl) {
    const s = String(d.date);
    const t = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +(s.slice(9, 11) || 0));
    const v = Number(d.value);
    if (Number.isFinite(t) && Number.isFinite(v)) out.push([t, v]);
  }
  return out;
}

export interface StreetRaw {
  at: number;
  videos: Video[];
  okCh: number;
  tone?: Point[];
  vol?: Point[];
  gdeltAt?: number;
  /** Kiedy ostatnio udało się pobrać filmy (starsze zapisy tego pola nie mają). */
  ytAt?: number;
}

const KEY = 'cm_street_v1';
const HKEY = 'cm_street_hist_v1';
const TTL = 3 * 3600_000;
const GDELT_TTL = 12 * 3600_000;

export function cachedStreet(): StreetRaw | null {
  try { const r = localStorage.getItem(KEY); return r ? (JSON.parse(r) as StreetRaw) : null; } catch { return null; }
}

/** Historia dziennych odczytów YouTube: [dzień UTC, wskaźnik oglądalności]. */
export function streetHistory(): Point[] {
  try { return (JSON.parse(localStorage.getItem(HKEY) || '[]') as Point[]).filter((p) => Array.isArray(p)); } catch { return []; }
}
export function pushHistory(hist: Point[], day: number, v: number): Point[] {
  const h = hist.filter((p) => p[0] !== day);
  h.push([day, v]);
  h.sort((a, b) => a[0] - b[0]);
  return h.slice(-730);
}

const gdeltUrl = (mode: string) =>
  `https://api.gdeltproject.org/api/v2/doc/doc?query=bitcoin&mode=${mode}&format=json&timespan=3m`;

let inflight: Promise<StreetRaw | null> | null = null;

export function loadStreet(force = false): Promise<StreetRaw | null> {
  const c = cachedStreet();
  if (!force && c && Date.now() - c.at < TTL) return Promise.resolve(c);
  if (inflight) return inflight;
  inflight = (async () => {
    const feeds = await Promise.allSettled(
      CHANNELS.map((ch) => fetchWithTimeout(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`, 10000).then((r) => r.text()).then((x) => parseYtFeed(x, ch.name))),
    );
    const videos = feeds.flatMap((f) => (f.status === 'fulfilled' ? f.value : []));
    const okCh = feeds.filter((f) => f.status === 'fulfilled' && f.value.length).length;
    let tone = c?.tone, vol = c?.vol, gdeltAt = c?.gdeltAt;
    if (!gdeltAt || Date.now() - gdeltAt > GDELT_TTL || force) {
      // GDELT prosi o odstęp kilku sekund między zapytaniami.
      // Każde osobno (sugestia #305.2): błąd jednego nie kasuje drugiego, a zostaje poprzedni odczyt.
      try {
        const t = parseGdelt(await fetchWithTimeout(gdeltUrl('timelinetone'), 20000).then((r) => r.json()));
        if (t.length > 10 && t.every((p) => Math.abs(p[1]) < 30)) { tone = t; gdeltAt = Date.now(); }
      } catch { /* GDELT bywa przeciążony */ }
      await new Promise((r) => setTimeout(r, 6000));
      try {
        const v = parseGdelt(await fetchWithTimeout(gdeltUrl('timelinevol'), 20000).then((r) => r.json()));
        if (v.length > 10 && v.every((p) => p[1] >= 0 && p[1] < 100)) vol = v;
      } catch { /* zostaje poprzedni odczyt */ }
    }
    if (!videos.length && !tone) return c;
    const d: StreetRaw = { at: Date.now(), videos: videos.length ? videos : c?.videos ?? [], okCh, tone, vol, gdeltAt, ytAt: videos.length ? Date.now() : c?.ytAt ?? c?.at };
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* brak miejsca */ }
    return d;
  })().finally(() => { inflight = null; });
  return inflight;
}
