import { detectCycles, HALVINGS } from './cycleStats';
import type { Point } from './stats';

/**
 * Zegar cyklu (wg memo Cowena „Bitcoin and the Cycle Clock”, 10.2026): ile dni minęło od szczytu
 * i od halvingu, w porównaniu z tym, kiedy wypadały dołki w poprzednich cyklach.
 */
const DAY = 86_400_000;

export interface ClockRow { label: string; topToBottom: number | null; halvingToBottom: number | null; drawdown: number | null }
export interface CycleClock {
  daysSinceTop: number | null;
  daysSinceHalving: number;
  drawdownNow: number | null;
  past: ClockRow[];
  window: [number, number] | null; // min–max dni od szczytu do dołka w zakończonych cyklach
  halvingWindow: [number, number] | null;
  state: 'przed oknem' | 'w oknie dołka' | 'po oknie' | 'brak danych';
}

export function cycleClock(closes: Point[], now = Date.now()): CycleClock {
  const cycles = detectCycles(closes, now);
  const lastH = [...HALVINGS].reverse().find((h) => h.t <= now) ?? HALVINGS[HALVINGS.length - 1];
  const cur = cycles.find((c) => c.halving === lastH.t);
  const past: ClockRow[] = cycles
    .filter((c) => c.complete && c.top && c.bottomAfter)
    .map((c) => ({
      label: c.label,
      topToBottom: Math.round((c.bottomAfter!.t - c.top!.t) / DAY),
      halvingToBottom: Math.round((c.bottomAfter!.t - c.halving) / DAY),
      drawdown: (c.bottomAfter!.p / c.top!.p - 1) * 100,
    }));
  const tb = past.map((p) => p.topToBottom!).filter(Number.isFinite);
  const hb = past.map((p) => p.halvingToBottom!).filter(Number.isFinite);
  const last = closes[closes.length - 1];
  const daysSinceTop = cur?.top && !cur.complete ? Math.round((now - cur.top.t) / DAY) : null;
  const window: [number, number] | null = tb.length ? [Math.min(...tb), Math.max(...tb)] : null;
  let state: CycleClock['state'] = 'brak danych';
  if (daysSinceTop != null && window) state = daysSinceTop < window[0] ? 'przed oknem' : daysSinceTop <= window[1] ? 'w oknie dołka' : 'po oknie';
  return {
    daysSinceTop,
    daysSinceHalving: Math.round((now - lastH.t) / DAY),
    drawdownNow: cur?.top && last ? (last[1] / cur.top.p - 1) * 100 : null,
    past,
    window,
    halvingWindow: hb.length ? [Math.min(...hb), Math.max(...hb)] : null,
    state,
  };
}

/** Udział dni (w %) spędzonych w każdym paśmie ryzyka 0–0,1 … 0,9–1. */
export function timeInBands(risk: Point[], from = 0): number[] {
  const n = new Array(10).fill(0);
  let tot = 0;
  for (const [t, r] of risk) {
    if (t < from || !Number.isFinite(r)) continue;
    n[Math.min(9, Math.max(0, Math.floor(r * 10)))]++;
    tot++;
  }
  return n.map((x) => (tot ? (x / tot) * 100 : 0));
}

/** Średni zwrot po N dniach od wejścia w dane pasmo ryzyka (ile historycznie dawał zakup w danym paśmie). */
export function forwardReturnByBand(risk: Point[], closes: Point[], days = 365): Array<{ n: number; median: number | null; up: number | null }> {
  const px = new Map<number, number>();
  for (const [t, p] of closes) px.set(Math.floor(t / DAY), p);
  const buckets: number[][] = Array.from({ length: 10 }, () => []);
  for (const [t, r] of risk) {
    const d = Math.floor(t / DAY);
    const p0 = px.get(d), p1 = px.get(d + days);
    if (!p0 || !p1) continue;
    buckets[Math.min(9, Math.max(0, Math.floor(r * 10)))].push((p1 / p0 - 1) * 100);
  }
  return buckets.map((b) => {
    if (!b.length) return { n: 0, median: null, up: null };
    const s = [...b].sort((x, y) => x - y);
    return { n: b.length, median: s[Math.floor(s.length / 2)], up: (b.filter((x) => x > 0).length / b.length) * 100 };
  });
}
