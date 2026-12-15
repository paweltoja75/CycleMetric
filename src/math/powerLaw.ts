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
