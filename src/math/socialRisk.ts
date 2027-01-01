import type { Kline } from '../core/dataClient';
import type { Point } from './stats';

/**
 * Ryzyko społeczne (Social Risk) i apatia, w duchu wskaźnika Cowena: jak bardzo „ulica” interesuje się
 * Bitcoinem. Cowen łączy wyszukiwania Google, YouTube i X. Te źródła nie mają darmowego API bez klucza,
 * więc składamy darmowe zamienniki, każdy w skali 0–1 (log, min–max z całej historii):
 *  - wyświetlenia artykułu „Bitcoin” w Wikipedii (od 07.2015),
 *  - wyświetlenia artykułu „Cryptocurrency” w Wikipedii (od 07.2015),
 *  - miesięczny obrót BTC/USDT na Binance w USD (od 09.2017; bez miesięcy promocji „zero opłat”
 *    07.2022–03.2023, która sztucznie zawyżała obrót).
 * Wynik poniżej 0,10 = apatia (dna cykli 2015, 2018/19, 2022 wypadały przy niskiej uwadze tłumu).
 */

export const APATHY = 0.1;
const MONTH = (t: number): number => {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
};

/** Miesięczny obrót w USD (suma wolumen × zamknięcie) z dziennych świec od `from`; bez bieżącego, niepełnego miesiąca. */
export function monthlyUsdVolume(daily: Kline[], from: number, now = Date.now()): Point[] {
  const m = new Map<number, number>();
  for (const k of daily) {
    if (k[0] < from) continue;
    const key = MONTH(k[0]);
    m.set(key, (m.get(key) ?? 0) + k[5] * k[4]);
  }
  const cur = MONTH(now);
  const skipFrom = Date.UTC(2022, 6, 1);
  const skipTo = Date.UTC(2023, 2, 1);
  return [...m.entries()].filter(([t, v]) => t < cur && v > 0 && !(t >= skipFrom && t <= skipTo)).sort((a, b) => a[0] - b[0]);
}

/** Skala 0–1: log, min–max z całej historii serii. */
export function logMinMax(s: Point[]): Point[] {
  const ok = s.filter((p) => p[1] > 0);
  if (ok.length < 2) return [];
  const l = ok.map((p) => Math.log(p[1]));
  const lo = Math.min(...l);
  const hi = Math.max(...l);
  if (hi - lo < 1e-9) return [];
  return ok.map((p, i) => [MONTH(p[0]), (l[i] - lo) / (hi - lo)] as Point);
}

/** Średnia dostępnych składników w każdym miesiącu. */
export function composite(parts: Point[][]): Point[] {
  const m = new Map<number, { s: number; n: number }>();
  for (const p of parts) for (const [t, v] of p) {
    const r = m.get(t) ?? { s: 0, n: 0 };
    r.s += v;
    r.n++;
    m.set(t, r);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, r]) => [t, r.s / r.n] as Point);
}

export function socialLabel(v: number | null): string {
  if (v == null) return 'brak danych';
  if (v < APATHY) return 'apatia: tłum nie interesuje się Bitcoinem';
  if (v < 0.3) return 'niska uwaga tłumu';
  if (v < 0.6) return 'umiarkowana uwaga';
  if (v < 0.8) return 'wysoka uwaga';
  return 'euforia uwagi: blisko szczytów zainteresowania';
}

export interface ApathyCapitulationResult {
  active: boolean;
  score: number;
  reason: string;
}

/**
 * Sygnał 'Kapitulacja z Apatii' (Apathy Capitulation Gauge):
 * Połączenie braku zainteresowania (Social Risk / attention < 0,10) oraz braku skrajnego strachu
 * w Fear & Greed (F&G neutralne / umiarkowany strach 20–55), sygnalizujące fazę apatycznego dna.
 */
export function detectApathyCapitulation(
  socialRiskVal: number | null,
  fngVal: number | null
): ApathyCapitulationResult {
  if (socialRiskVal == null || fngVal == null) {
    return {
      active: false,
      score: 0,
      reason: 'Brak danych do wyznaczenia apatii (wymagane Social Risk i Fear & Greed)',
    };
  }

  const isApathetic = socialRiskVal < APATHY;
  const isModerateFng = fngVal >= 20 && fngVal <= 55;

  if (isApathetic && isModerateFng) {
    const socialFactor = Math.max(0, (APATHY - socialRiskVal) / APATHY);
    const fngDist = Math.abs(fngVal - 37.5) / 17.5;
    const score = Math.round(50 + 50 * socialFactor * (1 - 0.5 * fngDist));
    return {
      active: true,
      score: Math.min(100, Math.max(50, score)),
      reason: 'Sygnatura dna apatycznego: zerowe zainteresowanie ulicy przy braku skrajnej paniki',
    };
  }

  if (isApathetic) {
    return {
      active: false,
      score: Math.round(Math.max(0, (APATHY - socialRiskVal) / APATHY) * 40),
      reason: 'Zainteresowanie w strefie apatii (<0,10), ale sentyment poza neutralno-umiarkowaną strefą strachu',
    };
  }

  return {
    active: false,
    score: 0,
    reason: 'Wskaźnik zainteresowania powyżej strefy apatii (≥0,10)',
  };
}

/** Miesiące od ostatniego wyjścia ze strefy apatii (do sprawdzania, jak długo trwa apatia). */
export function apathyRun(s: Point[]): number {
  let n = 0;
  for (let i = s.length - 1; i >= 0 && s[i][1] < APATHY; i--) n++;
  return n;
}
