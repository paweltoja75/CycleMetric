import type { Point } from './stats';
import type { Video } from '../core/streetData';

const DAY = 86_400_000;

const median = (a: number[]): number => {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Oglądalność świeżych odcinków: dla każdego kanału mediana wyświetleń zwykłych filmów (bez Shorts)
 * w wieku 2–14 dni, potem suma po kanałach. Rośnie, gdy więcej ludzi ogląda treści o krypto.
 */
export function freshViews(videos: Video[], now = Date.now()): { total: number; channels: number } | null {
  const by = new Map<string, number[]>();
  for (const v of videos) {
    const age = (now - v.t) / DAY;
    if (v.short || age < 2 || age > 14) continue;
    (by.get(v.ch) ?? by.set(v.ch, []).get(v.ch)!).push(v.views);
  }
  if (!by.size) return null;
  let total = 0;
  for (const a of by.values()) total += median(a);
  return { total: Math.round(total), channels: by.size };
}

/** Słowa strachu i chciwości w tytułach (angielskie, bo kanały są anglojęzyczne). */
const FEAR = ['crash', 'dump', 'collapse', 'warning', 'scared', 'fear', 'bear', 'bearish', 'capitulat*', 'panic', 'selling', 'drop', 'plunge', 'recession', 'liquidat*', 'danger', 'worst', 'dead', 'bleed'];
const GREED = ['moon', 'pump', 'rally', 'bull', 'bullish', 'breakout', 'ath', 'all-time high', 'explode', 'skyrocket', 'surge', 'millionaire', 'rich', 'buy now', 'parabolic', '100x', '10x', 'massive gains', 'soar', 'altseason', 'send'];

const hits = (title: string, words: string[]): number => {
  const t = ' ' + title.toLowerCase().replace(/[^a-z0-9\-% ]+/g, ' ') + ' ';
  return words.filter((w) => (w.endsWith('*') ? t.includes(' ' + w.slice(0, -1)) : t.includes(' ' + w + ' '))).length;
};

/** Ton tytułów z ostatnich 7 dni: −1 (sam strach) … +1 (sama chciwość). */
export function titleTone(videos: Video[], now = Date.now()): { tone: number; fear: number; greed: number; n: number } | null {
  const v = videos.filter((x) => now - x.t <= 7 * DAY);
  if (v.length < 5) return null;
  let fear = 0, greed = 0;
  for (const x of v) { fear += hits(x.title, FEAR); greed += hits(x.title, GREED); }
  const n = fear + greed;
  return { tone: n ? (greed - fear) / n : 0, fear, greed, n: v.length };
}

/** Odczyt na tle własnej historii: percentyl 0–100 (ile dni miało niższą wartość). */
export function percentile(hist: Point[], v: number): number | null {
  if (hist.length < 7) return null;
  return Math.round((hist.filter((p) => p[1] <= v).length / hist.length) * 100);
}

/** Ostatnie 7 dni vs poprzednie 3 miesiące (dla GDELT). */
export function recentVsBase(pts: Point[]): { recent: number; base: number; diff: number } | null {
  if (pts.length < 30) return null;
  const cut = pts[pts.length - 1][0] - 7 * DAY;
  const r = pts.filter((p) => p[0] > cut).map((p) => p[1]);
  const b = pts.filter((p) => p[0] <= cut).map((p) => p[1]);
  if (!r.length || !b.length) return null;
  const recent = r.reduce((a, x) => a + x, 0) / r.length;
  const base = b.reduce((a, x) => a + x, 0) / b.length;
  return { recent, base, diff: recent - base };
}

export type StreetMood = 'apatia' | 'spokój' | 'ożywienie' | 'euforia' | 'strach';

/**
 * Werdykt „ulicy” z dostępnych składników. uwaga: percentyl uwagi 0–100 (Wikipedia i/lub YouTube),
 * ton: −1…+1 (tytuły i/lub prasa). Brak danych = null.
 */
export function streetMood(attention: number | null, tone: number | null): StreetMood | null {
  if (attention == null && tone == null) return null;
  const a = attention ?? 50, t = tone ?? 0;
  if (t <= -0.35 && a >= 40) return 'strach';
  if (a >= 85 && t >= 0.2) return 'euforia';
  if (a >= 65) return 'ożywienie';
  if (a <= 30) return 'apatia';
  return 'spokój';
}
