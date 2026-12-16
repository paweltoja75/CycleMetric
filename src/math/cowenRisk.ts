import { EARLY_CLOSES, EARLY_START } from '../data/btcEarly';
import type { Point } from './stats';

/**
 * Wskaźnik ryzyka w stylu Benjamina Cowena (publiczne odwzorowanie, jego wzór jest zamknięty).
 * Cowen opisuje go jako ryzyko „z historycznej ceny, czasu i zmienności”, z uwzględnieniem
 * malejących zwrotów i wydłużających się cykli. Najpopularniejsze otwarte odwzorowanie:
 *   x = ln(cena / SMA 374 dni) × (dni od bloku genezy)^0,395
 *   ryzyko = (x − min dotąd) / (max dotąd − min dotąd)
 * Mnożnik czasu wyrównuje malejące odchylenia kolejnych cykli. Normalizacja liczy min i max
 * tylko z przeszłości, więc historyczne odczyty się nie zmieniają (brak „przemalowania”).
 * Opcja: wygładzenie EMA x (dni), żeby zdjąć dzienny szum.
 */
export const GENESIS = Date.UTC(2009, 0, 3);
const DAY = 86_400_000;
export const MA_DAYS = 374;
export const TIME_EXP = 0.395;

export interface CowenRisk { series: Point[]; last: number; mn: number; mx: number; ma: number; idx: number }

/** Łączy dane wczesne (CoinDesk 2010–2011) z podanymi zamknięciami dziennymi (posortowanymi). */
export function withEarly(closes: Point[]): Point[] {
  const first = closes.length ? closes[0][0] : Infinity;
  const early: Point[] = [];
  for (let i = 0; i < EARLY_CLOSES.length; i++) {
    const t = EARLY_START + i * DAY;
    if (t < first - DAY / 2) early.push([t, EARLY_CLOSES[i]]);
  }
  return [...early, ...closes];
}

export function cowenRiskSeries(closesIn: Point[], smooth = 0): CowenRisk | null {
  // bez ciągłej historii od 2011 r. (Bitstamp) średnia 374 dni i normalizacja byłyby błędne
  if (!closesIn.length || closesIn[0][0] > Date.UTC(2011, 8, 1)) return null;
  const c = withEarly(closesIn.filter((p) => p[1] > 0));
  if (c.length < 800) return null;
  const k = smooth > 1 ? 2 / (smooth + 1) : 1;
  let sum = 0, mn = Infinity, mx = -Infinity, e: number | null = null, ma = 0, idx = 0;
  const series: Point[] = [];
  for (let i = 0; i < c.length; i++) {
    sum += c[i][1];
    if (i >= MA_DAYS) sum -= c[i - MA_DAYS][1];
    ma = sum / Math.min(i + 1, MA_DAYS);
    idx = Math.max(1, Math.round((c[i][0] - GENESIS) / DAY));
    const x = Math.log(c[i][1] / ma) * Math.pow(idx, TIME_EXP);
    e = e == null ? x : e + k * (x - e);
    mn = Math.min(mn, e);
    mx = Math.max(mx, e);
    // pierwsze ~1000 dni to „chaos” małego rynku: liczymy je do min/max, ale nie pokazujemy
    if (c[i][0] >= GENESIS + 1000 * DAY && mx > mn) series.push([c[i][0], (e - mn) / (mx - mn)]);
  }
  if (!series.length) return null;
  return { series, last: series[series.length - 1][1], mn, mx, ma, idx };
}

/** Cena, przy której dziś ryzyko wyniosłoby r (odwrócenie wzoru przy dzisiejszej SMA i min/max). */
export function priceAtRisk(r: number, cr: CowenRisk): number {
  return Math.exp((r * (cr.mx - cr.mn) + cr.mn) / Math.pow(cr.idx, TIME_EXP) + Math.log(cr.ma));
}

export type RiskModel = 'cowen' | 'pl' | 'mix';
export const RISK_MODELS: Array<[RiskModel, string]> = [
  ['cowen', 'Cowen (SMA 374 dni × czas)'],
  ['pl', 'Power Law (trend potęgowy)'],
  ['mix', 'Średnia obu modeli'],
];
