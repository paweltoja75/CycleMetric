import { GENESIS } from './cowenRisk';
import type { Point } from './stats';

/**
 * Wachlarz kwantylowy Bitcoina z pracy Benjamina Cowena
 * „Asymmetric Tail Curvature in Bitcoin Price Quantiles” (29.05.2026, darmowy PDF na benjamincowen.com/reports).
 * Model: log10(cena) = c + a·x + b·x², gdzie x = ln(dni od bloku genezy) − 7,9914.
 * Dolne pasma mają wspólną (małą) krzywiznę, górne wspólną, mocniejszą: szczyty spłaszczają się szybciej niż dołki.
 * Współczynniki stałe, opublikowane w pracy. To opis rozkładu historycznego, nie prognoza.
 */
const DAY = 86_400_000;
export const MU = 7.9914;

export interface Band { q: number; label: string; c: number; a: number; b: number; color: string }

export const BANDS: Band[] = [
  { q: 1, label: 'Q1', c: 2.837, a: 2.578, b: -0.0241, color: '#ef4444' },
  { q: 10, label: 'Q10', c: 2.933, a: 2.552, b: -0.0241, color: '#f97316' },
  { q: 25, label: 'Q25', c: 3.004, a: 2.554, b: -0.0241, color: '#eab308' },
  { q: 50, label: 'Q50', c: 3.214, a: 2.482, b: -0.1126, color: '#f2f5fa' },
  { q: 75, label: 'Q75', c: 3.562, a: 2.283, b: -0.3259, color: '#22d3ee' },
  { q: 95, label: 'Q95', c: 3.897, a: 1.964, b: -0.3259, color: '#3b82f6' },
  { q: 99, label: 'Q99', c: 4.028, a: 1.904, b: -0.3259, color: '#a855f7' },
];

export function bandPrice(b: Band, t: number): number {
  const days = Math.max(1, (t - GENESIS) / DAY);
  const x = Math.log(days) - MU;
  return Math.pow(10, b.c + b.a * x + b.b * x * x);
}

/** Szacowany kwantyl ceny (0–100) przez interpolację w logarytmie między pasmami. */
export function quantileOf(price: number, t: number): number {
  const lp = Math.log(price);
  const pts = BANDS.map((b) => [Math.log(bandPrice(b, t)), b.q] as const);
  if (lp <= pts[0][0]) return Math.max(0, 1 - (pts[0][0] - lp) * 5);
  for (let i = 1; i < pts.length; i++) {
    if (lp <= pts[i][0]) {
      const [x0, q0] = pts[i - 1], [x1, q1] = pts[i];
      return q0 + ((lp - x0) / (x1 - x0)) * (q1 - q0);
    }
  }
  const last = pts[pts.length - 1];
  return Math.min(100, 99 + (lp - last[0]) * 5);
}

export function regimeOf(price: number, t: number): string {
  const p = BANDS.map((b) => bandPrice(b, t));
  if (price < p[0]) return 'poniżej Q1: skrajnie nisko';
  if (price < p[1]) return 'Q1–Q10: dolny ogon';
  if (price < p[2]) return 'Q10–Q25: nisko';
  if (price < p[3]) return 'Q25–Q50: poniżej mediany';
  if (price < p[4]) return 'Q50–Q75: powyżej mediany';
  if (price < p[5]) return 'Q75–Q95: górny ogon';
  if (price < p[6]) return 'Q95–Q99: skrajnie wysoko';
  return 'powyżej Q99: euforia';
}

/** Serie pasm od `from` do `to` co `stepDays` dni. */
export function bandSeries(from: number, to: number, stepDays = 7): Array<{ band: Band; pts: Point[] }> {
  return BANDS.map((band) => {
    const pts: Point[] = [];
    for (let t = from; t <= to; t += stepDays * DAY) pts.push([t, bandPrice(band, t)]);
    return { band, pts };
  });
}

/** Odsetek historycznych dni, w których cena była poniżej danego pasma (sprawdzenie kalibracji). */
export function coverage(closes: Point[], from = Date.UTC(2011, 0, 1)): Record<number, number> {
  const out: Record<number, number> = {};
  const c = closes.filter(([t]) => t >= from);
  for (const b of BANDS) out[b.q] = c.length ? (c.filter(([t, p]) => p < bandPrice(b, t)).length / c.length) * 100 : NaN;
  return out;
}
