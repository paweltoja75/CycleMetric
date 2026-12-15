/**
 * Napięcie dźwigni 0..100 z jawnej formuły (nie „czarna skrzynka”):
 * - finansowanie (funding) w skali roku: 0% → 0 pkt, 30%+ → 50 pkt (ujemne = 0, shorty płacą),
 * - zmiana otwartych pozycji (OI) w 30 dni: −20% → 0 pkt, +40% → 30 pkt,
 * - stosunek kont long/short: 1,0 → 0 pkt, 3,0 → 20 pkt.
 * Wysoka wartość = dużo lewarowanych longów, rośnie ryzyko kaskady likwidacji w dół.
 */
export interface LeverageInput {
  fundingAnnualPct: number | null;
  oiChange30dPct: number | null;
  longShortRatio: number | null;
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

export function leverageTension(i: LeverageInput): { score: number | null; parts: [string, number, number][] } {
  const parts: [string, number, number][] = [];
  if (i.fundingAnnualPct != null) parts.push(['Finansowanie', clamp01(i.fundingAnnualPct / 30) * 50, 50]);
  if (i.oiChange30dPct != null) parts.push(['Otwarte pozycje', clamp01((i.oiChange30dPct + 20) / 60) * 30, 30]);
  if (i.longShortRatio != null) parts.push(['Long/short', clamp01((i.longShortRatio - 1) / 2) * 20, 20]);
  if (!parts.length) return { score: null, parts };
  const got = parts.reduce((s, p) => s + p[1], 0);
  const max = parts.reduce((s, p) => s + p[2], 0);
  return { score: Math.round((got / max) * 100), parts };
}

/** Stopa finansowania z jednego okresu 8 h → % w skali roku (3 okresy dziennie). */
export const fundingToAnnualPct = (rate8h: number): number => rate8h * 3 * 365 * 100;
