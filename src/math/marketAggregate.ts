/**
 * Wspólne klocki agregatu rynku (Pulpit → linia kryzys – dodruk i pompowanie, src/math/worldPulse.ts):
 * próbkowanie serii na siatce, percentyl w czasie bez zaglądania w przyszłość, średnia na siatce,
 * strefy linii i zdania, które uczą.
 */
import type { Point } from './stats';

const DAY = 86_400_000;

/** Seria próbkowana na siatce (ostatnia znana wartość), żeby percentyle w czasie liczyły się szybko. */
export function sampleOn(s: Point[], grid: number[], maxGap = 120 * DAY): Point[] {
  const out: Point[] = [];
  if (!s.length) return out;
  for (const t of grid) {
    if (t < s[0][0]) continue;
    let lo = 0, hi = s.length - 1, a = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m][0] <= t) { a = m; lo = m + 1; } else hi = m - 1; }
    if (a >= 0 && t - s[a][0] <= maxGap) out.push([t, s[a][1]]);
  }
  return out;
}

/**
 * Percentyl w czasie bez zaglądania w przyszłość: w każdym punkcie miejsce wartości wśród
 * wszystkich wcześniejszych punktów tej serii (0–1). `badHigh=false` odwraca skalę.
 * `minN` = ile punktów historii potrzeba, zanim zaczniemy oceniać.
 */
export function expandingPercentile(s: Point[], badHigh: boolean, minN = 26): Point[] {
  const out: Point[] = [];
  const sorted: number[] = [];
  for (const [t, v] of s) {
    // wstaw do posortowanej listy
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; }
    sorted.splice(lo, 0, v);
    if (sorted.length < minN) continue;
    const p = lo / (sorted.length - 1);
    out.push([t, badHigh ? p : 1 - p]);
  }
  return out;
}

/** Średnia kilku serii 0–1 na siatce (np. składników stresu); punkt, gdy jest co najmniej `min` składników. */
export function meanOn(series: Point[][], grid: number[], min = 2, maxGap = 120 * DAY): Point[] {
  const out: Point[] = [];
  for (const t of grid) {
    let sum = 0, n = 0;
    for (const s of series) {
      if (!s.length || t < s[0][0]) continue;
      const i = lastIdx(s, t);
      if (i < 0 || t - s[i][0] > maxGap) continue;
      sum += s[i][1]; n++;
    }
    if (n >= min) out.push([t, sum / n]);
  }
  return out;
}

function lastIdx(s: Point[], t: number): number {
  let lo = 0, hi = s.length - 1, a = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m][0] <= t) { a = m; lo = m + 1; } else hi = m - 1; }
  return a;
}

/** Siatka czasu: co `stepDays` od `from` do `to` (plus sam koniec). */
export function timeGrid(from: number, to: number, stepDays = 7): number[] {
  const g: number[] = [];
  const start = Math.floor(from / DAY) * DAY;
  for (let t = start; t < to; t += stepDays * DAY) g.push(t);
  if (!g.length || to - g[g.length - 1] > DAY / 2) g.push(to);
  return g;
}

/** Strefy linii: 0 = kryzys (czerwień), 1 = dodruk i pompowanie (zieleń). */
export const PULSE_ZONES: Array<{ to: number; name: string; color: string }> = [
  { to: 0.3, name: 'Blisko kryzysu', color: '#ef4444' },
  { to: 0.45, name: 'Słabnie', color: '#f59e0b' },
  { to: 0.55, name: 'Środek', color: '#94a3b8' },
  { to: 0.7, name: 'Ożywienie', color: '#84cc16' },
  { to: 1.01, name: 'Pompowanie', color: '#22c55e' },
];

export const pulseZone = (v: number): { name: string; color: string } => PULSE_ZONES.find((z) => v < z.to) ?? PULSE_ZONES[PULSE_ZONES.length - 1];

/** Kierunek w ostatnich dniach: góra / dół / bok (próg 0,03 na 30 dni). */
export function pulseTrend(now: number | null, before: number | null, eps = 0.03): 'up' | 'down' | 'flat' | null {
  if (now == null || before == null) return null;
  const d = now - before;
  return d > eps ? 'up' : d < -eps ? 'down' : 'flat';
}

/** Jedno zdanie, które uczy: gdzie jesteśmy i co to historycznie znaczyło (bez prognozy ceny). */
export function pulseLesson(v: number | null): string {
  if (v == null) return 'Czekam na co najmniej trzy filary.';
  if (v < 0.3) return 'Tak wyglądał świat w kryzysach: 2002, 2008–2009, wiosna 2020, 2022. Stres, drogi pieniądz, tania giełda. Dla cierpliwych to był czas kupowania.';
  if (v < 0.45) return 'Świat chłodnieje: pieniądz drożeje, kredyt się zacieśnia albo giełda słabnie. Warto patrzeć, czy linia dalej schodzi ku czerwieni.';
  if (v < 0.55) return 'Ani kryzys, ani bańka. Kierunek linii mówi teraz więcej niż jej poziom.';
  if (v < 0.7) return 'Świat się rozgrzewa: pieniądz tanieje albo przybywa, giełda rośnie, stres jest niski. Tak zwykle wygląda środek hossy.';
  return 'Tak wyglądały szczyty dodruku i pompowania: 2000, 2007, 2021. Giełda droga, pieniądza dużo. Im wyżej, tym bliżej końca imprezy, a nie początku.';
}
