/**
 * Zwarty zapis serii [czas, wartość] do pamięci telefonu. Limit localStorage to ok. 5,2 mln znaków, a FRED, Yahoo
 * i on-chain w zwykłym zapisie potrafiły go wypełnić i wtedy nowe dane (także ustawienia) przestawały się zapisywać.
 * Zamiast pełnych znaczników czasu trzymamy odstęp od poprzedniego punktu: [t0, v0, 1, v1, 1, v2…] w jednostce `u`.
 */
import type { Point } from '../math/stats';

export interface Packed { u: number; p: number[] }
const DAY = 86_400_000;

export function packPts(pts: Point[]): Packed {
  const u = pts.every(([t]) => t % DAY === 0) ? DAY : 60_000;
  const p: number[] = [];
  let prev = 0;
  for (const [t, v] of pts) { const k = Math.round(t / u); p.push(k - prev, +v.toPrecision(9)); prev = k; }
  return { u, p };
}

/** Czyta zwarty zapis; dawny format (lista punktów) zwraca bez zmian. */
export function unpackPts(x: Packed | Point[] | undefined | null): Point[] {
  if (!x) return [];
  if (Array.isArray(x)) return x;
  const out: Point[] = [];
  let k = 0;
  for (let i = 0; i + 1 < x.p.length; i += 2) { k += x.p[i]; out.push([k * x.u, x.p[i + 1]]); }
  return out;
}
