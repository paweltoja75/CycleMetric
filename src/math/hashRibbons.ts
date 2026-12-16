import type { Point } from './stats';

const DAY = 86_400_000;

/** Średnia krocząca po czasie (okno w dniach) dla nieregularnej serii. */
export function smaDays(s: Point[], days: number): Point[] {
  const out: Point[] = [];
  let j = 0, sum = 0;
  for (let i = 0; i < s.length; i++) {
    sum += s[i][1];
    while (s[j][0] <= s[i][0] - days * DAY) { sum -= s[j][1]; j++; }
    if (s[i][0] - s[0][0] >= days * DAY) out.push([s[i][0], sum / (i - j + 1)]);
  }
  return out;
}

export interface Ribbons { fast: Point[]; slow: Point[]; state: 'capitulation' | 'recovery' | 'normal'; since: number | null; lastBuy: number | null }

/**
 * Hash Ribbons (publiczna koncepcja Charlesa Edwardsa): 30- i 60-dniowa średnia hashrate.
 * 30D pod 60D = kapitulacja górników. Powrót 30D nad 60D = koniec kapitulacji („odbicie”),
 * historycznie dobre okna akumulacji. „recovery” trwa 30 dni po przecięciu w górę.
 */
export function hashRibbons(hash: Point[], now = hash.length ? hash[hash.length - 1][0] : 0): Ribbons | null {
  const fast = smaDays(hash, 30), slow = smaDays(hash, 60);
  if (slow.length < 2) return null;
  const m = new Map(slow.map((p) => [p[0], p[1]]));
  let state: Ribbons['state'] = 'normal';
  let since: number | null = null, lastBuy: number | null = null, prevBelow: boolean | null = null;
  for (const [t, f] of fast) {
    const sl = m.get(t);
    if (sl == null) continue;
    const below = f < sl;
    if (prevBelow != null && below !== prevBelow) {
      since = t;
      if (!below) lastBuy = t;
    }
    prevBelow = below;
  }
  if (prevBelow) state = 'capitulation';
  else if (lastBuy != null && now - lastBuy < 30 * DAY) state = 'recovery';
  return { fast, slow, state, since, lastBuy };
}
