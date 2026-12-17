import type { Point } from './stats';

/**
 * Ryzyko on-chain 0–1, wzorowane na „On-Chain Metrics Historical Risk” z Into the Cryptoverse
 * (otwarte odwzorowanie: github.com/aussiekarl-gif/cowen-risk-matrix). Każdy wskaźnik przeliczamy na 0–1
 * według jego historycznego zakresu dla całej historii BTC (stałe progi z cykli 2011–2025, bo darmowe API
 * daje tylko ostatnie 4 lata), a wynik to średnia ważona.
 */
export interface OnchainComponent { id: string; name: string; lo: number; hi: number; log?: boolean }

export const COMPONENTS: OnchainComponent[] = [
  { id: 'mvrv-zscore', name: 'MVRV Z-Score', lo: -0.5, hi: 7 },
  { id: 'mvrv', name: 'MVRV (cena / cena realizowana)', lo: 0.7, hi: 3.8, log: true },
  { id: 'nupl', name: 'NUPL', lo: -0.25, hi: 0.75 },
  { id: 'puell-multiple', name: 'Puell Multiple', lo: 0.4, hi: 3.5, log: true },
  { id: 'sth-mvrv', name: 'Cena / koszt STH', lo: 0.7, hi: 1.8, log: true },
];

export function scale(v: number, c: OnchainComponent): number {
  const f = c.log ? Math.log : (x: number) => x;
  if (c.log && v <= 0) return 0;
  return Math.max(0, Math.min(1, (f(v) - f(c.lo)) / (f(c.hi) - f(c.lo))));
}

/** Iloraz dwóch serii dziennych (np. cena / cena realizowana). */
export function divide(a: Point[], b: Point[]): Point[] {
  const m = new Map<number, number>();
  for (const [t, v] of b) m.set(Math.floor(t / 86_400_000), v);
  const out: Point[] = [];
  for (const [t, v] of a) {
    const d = m.get(Math.floor(t / 86_400_000));
    if (d && d > 0) out.push([t, v / d]);
  }
  return out;
}

export interface OnchainRiskResult { total: number | null; parts: Array<{ c: OnchainComponent; value: number | null; risk: number | null }>; series: Point[] }

/** Składa ryzyko z dostępnych serii. `w` to wagi 0–1 (domyślnie wszystkie 1). Seria historyczna = dni, w których są wszystkie składniki z wagą > 0. */
export function onchainRisk(series: Record<string, Point[]>, w: Record<string, number> = {}): OnchainRiskResult {
  const parts = COMPONENTS.map((c) => {
    const s = series[c.id] ?? [];
    const last = s[s.length - 1];
    return { c, value: last ? last[1] : null, risk: last ? scale(last[1], c) : null };
  });
  const used = parts.filter((p) => p.risk != null && (w[p.c.id] ?? 1) > 0);
  const wsum = used.reduce((a, p) => a + (w[p.c.id] ?? 1), 0);
  const total = wsum ? used.reduce((a, p) => a + p.risk! * (w[p.c.id] ?? 1), 0) / wsum : null;
  // historia
  const maps = used.map((p) => new Map((series[p.c.id] ?? []).map(([t, v]) => [Math.floor(t / 86_400_000), v])));
  const base = used.length ? series[used[0].c.id] ?? [] : [];
  const out: Point[] = [];
  for (const [t] of base) {
    const d = Math.floor(t / 86_400_000);
    let s = 0, ok = true;
    used.forEach((p, i) => {
      const v = maps[i].get(d);
      if (v == null) ok = false;
      else s += scale(v, p.c) * (w[p.c.id] ?? 1);
    });
    if (ok && wsum) out.push([t, s / wsum]);
  }
  return { total, parts, series: out };
}
