/**
 * Model Power Law ceny BTC (trend potęgowy względem dni od bloku genezy).
 * Ryzyko 0..1 = położenie log-odchylenia ceny od trendu między najniższym
 * i najwyższym odchyleniem w dostępnej historii. Przybliżenie, nie formuła ITC.
 */

export const GENESIS_MS = Date.UTC(2009, 0, 3);
const DAY = 86_400_000;
const A = 1.0117e-17;
const B = 5.82;

export function powerLawFair(timeMs: number): number {
  const days = Math.max(1, (timeMs - GENESIS_MS) / DAY);
  return A * Math.pow(days, B);
}

export interface PowerLawRisk {
  risk: number;
  fair: number;
  /** cena / wartość trendu */
  multiple: number;
  minMultiple: number;
  maxMultiple: number;
}

/** points: [czas, cena zamknięcia] (np. świece tygodniowe), ostatni punkt = bieżąca cena */
export function evaluatePowerLawRisk(points: [number, number][]): PowerLawRisk | null {
  const valid = points.filter(([t, p]) => Number.isFinite(p) && p > 0 && t > GENESIS_MS);
  if (valid.length < 20) return null;
  const res = valid.map(([t, p]) => Math.log10(p / powerLawFair(t)));
  const lo = Math.min(...res);
  const hi = Math.max(...res);
  const [tLast, pLast] = valid[valid.length - 1];
  const r = Math.log10(pLast / powerLawFair(tLast));
  const risk = hi > lo ? Math.max(0, Math.min(1, (r - lo) / (hi - lo))) : 0.5;
  return {
    risk: Number(risk.toFixed(4)),
    fair: powerLawFair(tLast),
    multiple: pLast / powerLawFair(tLast),
    minMultiple: Math.pow(10, lo),
    maxMultiple: Math.pow(10, hi),
  };
}

/** Początek danych Binance (normalizacja jak w bieżącym wskaźniku ryzyka). */
export const NORM_FROM = Date.UTC(2017, 7, 14);

/**
 * Historia ryzyka Power Law 0..1 dla każdego punktu. Zakres (min/max odchylenia) liczony
 * z danych od `normFrom`, tak jak bieżący wskaźnik, więc ostatni punkt odpowiada wartości na ekranie.
 */
export function powerLawRiskSeries(points: [number, number][], normFrom = NORM_FROM): [number, number][] {
  const valid = points.filter(([t, p]) => Number.isFinite(p) && p > 0 && t > GENESIS_MS);
  const ref = valid.filter(([t]) => t >= normFrom);
  if (ref.length < 20) return [];
  const res = (t: number, p: number) => Math.log10(p / powerLawFair(t));
  let lo = Infinity;
  let hi = -Infinity;
  for (const [t, p] of ref) {
    const r = res(t, p);
    if (r < lo) lo = r;
    if (r > hi) hi = r;
  }
  return valid.map(([t, p]) => [t, Math.max(0, Math.min(1, (res(t, p) - lo) / (hi - lo || 1)))]);
}
