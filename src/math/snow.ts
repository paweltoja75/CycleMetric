/** Kula Śnieżna: wartość, wynik i czas do celu przy stałej wpłacie i zwrocie. Symulacja, nie prognoza. */
export interface SnowHold { t: string; a: number; c?: number }
export interface SnowGoal { target: number; monthly: number; ret: number; infl: number }
export interface SnowResult { val: number; cost: number; pnl: number; pct: number | null; prog: number; months: number; when: number | null; realTarget: number | null; missing: number }

const MAX_MONTHS = 1200;

export function snowCalc(hold: SnowHold[], px: Record<string, number>, g: SnowGoal, now = Date.now()): SnowResult {
  const priced = hold.filter((h) => px[h.t]);
  const val = priced.reduce((s, h) => s + h.a * px[h.t], 0);
  const wc = priced.filter((h) => (h.c ?? 0) > 0);
  const cost = wc.reduce((s, h) => s + h.a * h.c!, 0);
  const pnl = wc.reduce((s, h) => s + h.a * px[h.t], 0) - cost;
  const r = g.ret / 100 / 12;
  let v = val, m = 0;
  while (v < g.target && m < MAX_MONTHS) { v = v * (1 + r) + g.monthly; m++; }
  const d = new Date(now);
  const when = m < MAX_MONTHS ? new Date(d.getFullYear(), d.getMonth() + m, 1).getTime() : null;
  return {
    val, cost, pnl, pct: cost > 0 ? (pnl / cost) * 100 : null, prog: g.target > 0 ? val / g.target : 0, months: m, when,
    realTarget: when == null ? null : g.target / Math.pow(1 + g.infl / 100, m / 12), missing: Math.max(0, g.target - val),
  };
}
