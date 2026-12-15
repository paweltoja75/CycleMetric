import type { Point } from './stats';

/**
 * Siatka rok × miesiąc dla mapy cieplnej.
 * mode 'avg': średnia wartości w miesiącu (np. ryzyko 0–1).
 * mode 'ret': zmiana % od ostatniej wartości poprzedniego miesiąca do ostatniej wartości miesiąca.
 */
export function monthGrid(series: Point[], mode: 'avg' | 'ret'): Array<{ year: number; cells: Array<number | null> }> {
  const sum = new Map<number, { s: number; n: number; last: number }>();
  for (const [t, v] of series) {
    const d = new Date(t);
    const k = d.getUTCFullYear() * 12 + d.getUTCMonth();
    const e = sum.get(k) ?? { s: 0, n: 0, last: v };
    e.s += v;
    e.n++;
    e.last = v;
    sum.set(k, e);
  }
  if (!sum.size) return [];
  const keys = [...sum.keys()];
  const y0 = Math.floor(Math.min(...keys) / 12), y1 = Math.floor(Math.max(...keys) / 12);
  const out: Array<{ year: number; cells: Array<number | null> }> = [];
  for (let y = y1; y >= y0; y--) {
    const cells: Array<number | null> = [];
    for (let m = 0; m < 12; m++) {
      const e = sum.get(y * 12 + m);
      if (!e) { cells.push(null); continue; }
      if (mode === 'avg') cells.push(e.s / e.n);
      else {
        const p = sum.get(y * 12 + m - 1);
        cells.push(p && p.last > 0 ? (e.last / p.last - 1) * 100 : null);
      }
    }
    out.push({ year: y, cells });
  }
  return out;
}

/** Kolor 0–1: zielony → żółty → czerwony. */
export function riskColor(r: number): string {
  const x = Math.max(0, Math.min(1, r));
  const h = 140 - 140 * x;
  return `hsl(${h.toFixed(0)} 70% ${(38 + 8 * Math.abs(x - 0.5)).toFixed(0)}%)`;
}

/** Kolor zwrotu %: czerwony dla spadków, zielony dla wzrostów, nasycenie do ±40%. */
export function retColor(p: number): string {
  const a = Math.min(1, Math.abs(p) / 40);
  return p >= 0 ? `rgba(34,197,94,${(0.15 + 0.75 * a).toFixed(2)})` : `rgba(239,68,68,${(0.15 + 0.75 * a).toFixed(2)})`;
}
