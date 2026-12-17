import type { Point } from '../math/stats';
import { fetchWithTimeout } from './dataClient';

/**
 * Zainteresowanie Bitcoinem: dzienne wyświetlenia artykułu „Bitcoin” w angielskiej Wikipedii
 * (Wikimedia REST API, darmowe, bez klucza). To publiczny zamiennik Google Trends, który nie ma
 * oficjalnego darmowego API. Cache 6 godzin.
 */

const KEY = 'cm_wiki_v1';
const TTL = 6 * 3600_000;
const DAY = 86_400_000;

export interface InterestData { at: number; pts: Point[] }

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');

export function parseWiki(json: unknown): Point[] {
  const items = (json as { items?: Array<{ timestamp: string; views: number }> })?.items ?? [];
  return items.map((x) => [Date.UTC(+x.timestamp.slice(0, 4), +x.timestamp.slice(4, 6) - 1, +x.timestamp.slice(6, 8)), Number(x.views)] as Point).filter((p) => Number.isFinite(p[1]));
}

export function cachedInterest(): InterestData | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as InterestData) : null;
  } catch {
    return null;
  }
}

let inflight: Promise<InterestData | null> | null = null;

export function loadInterest(): Promise<InterestData | null> {
  const c = cachedInterest();
  if (c && Date.now() - c.at < TTL) return Promise.resolve(c);
  if (inflight) return inflight;
  const end = Date.now() - DAY;
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/Bitcoin/daily/${ymd(end - 3 * 365 * DAY)}/${ymd(end)}`;
  inflight = fetchWithTimeout(url, 10000)
    .then((r) => r.json())
    .then((j) => {
      const d = { at: Date.now(), pts: parseWiki(j) };
      if (d.pts.length) localStorage.setItem(KEY, JSON.stringify(d));
      return d.pts.length ? d : c;
    })
    .catch(() => c)
    .finally(() => { inflight = null; });
  return inflight;
}

/** Średnia 7 dni i jej percentyl (0–100) wśród średnich 7-dniowych z całej historii. */
export function interestScore(pts: Point[]): { avg7: number; score: number; vsYear: number } | null {
  if (pts.length < 60) return null;
  const roll: number[] = [];
  for (let i = 6; i < pts.length; i++) {
    let s = 0;
    for (let j = i - 6; j <= i; j++) s += pts[j][1];
    roll.push(s / 7);
  }
  const avg7 = roll[roll.length - 1];
  const score = Math.round((roll.filter((v) => v <= avg7).length / roll.length) * 100);
  const yr = pts.slice(-365);
  const yAvg = yr.reduce((a, p) => a + p[1], 0) / yr.length;
  return { avg7, score, vsYear: (avg7 / yAvg - 1) * 100 };
}

/** Miesięczne wyświetlenia od lipca 2015 (początek danych Wikimedia), cache 24 h. */
const MKEY = 'cm_wiki_m_v1';
export function cachedInterestMonthly(): InterestData | null {
  try {
    const raw = localStorage.getItem(MKEY);
    return raw ? (JSON.parse(raw) as InterestData) : null;
  } catch {
    return null;
  }
}
export function loadInterestMonthly(): Promise<InterestData | null> {
  const c = cachedInterestMonthly();
  if (c && Date.now() - c.at < 24 * 3600_000) return Promise.resolve(c);
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/Bitcoin/monthly/20150701/${ymd(Date.now())}`;
  return fetchWithTimeout(url, 10000)
    .then((r) => r.json())
    .then((j) => {
      const d = { at: Date.now(), pts: parseWiki(j) };
      if (d.pts.length) localStorage.setItem(MKEY, JSON.stringify(d));
      return d.pts.length ? d : c;
    })
    .catch(() => c);
}

/** Miesięczne wyświetlenia dowolnego artykułu angielskiej Wikipedii od 07.2015 (cache 24 h). */
export function cachedWikiMonthly(article: string): InterestData | null {
  try {
    const raw = localStorage.getItem('cm_wiki_m_' + article);
    return raw ? (JSON.parse(raw) as InterestData) : null;
  } catch {
    return null;
  }
}
export function loadWikiMonthly(article: string): Promise<InterestData | null> {
  if (article === 'Bitcoin') return loadInterestMonthly();
  const c = cachedWikiMonthly(article);
  if (c && Date.now() - c.at < 24 * 3600_000) return Promise.resolve(c);
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/${encodeURIComponent(article)}/monthly/20150701/${ymd(Date.now())}`;
  return fetchWithTimeout(url, 10000)
    .then((r) => r.json())
    .then((j) => {
      const d = { at: Date.now(), pts: parseWiki(j) };
      if (d.pts.length) localStorage.setItem('cm_wiki_m_' + article, JSON.stringify(d));
      return d.pts.length ? d : c;
    })
    .catch(() => c);
}
