import { activeRisk } from '../../core/riskSelect';
import { realizedHistory } from '../../core/realized';
import { getData } from '../../core/store';
import { regimeLevel, regimeOdds, regimeSeries, volCompression, type RegimeLevel, type RegimeOdds } from '../../math/signals2212';
import type { Point } from '../../math/stats';

/** Reżim ryzyka (niski / średni / wysoki), liczony raz dla Wykresu ryzyka i „Gdzie jesteśmy”. */
export interface RegimeNow { series: Point[]; now: number; level: RegimeLevel; comp: number; gap: number; odds: RegimeOdds[] }

let memo: { key: string; v: RegimeNow | null } | null = null;

export function regimeNow(): RegimeNow | null {
  const D = getData();
  const rp = realizedHistory();
  const ar = D.daily.length ? activeRisk(D.daily, D.weekly, D.price) : null;
  if (!ar || !rp.length) return null;
  const key = `${D.closes.length}|${rp.length}|${ar.series.length}|${ar.last.toFixed(3)}`;
  if (memo?.key === key) return memo.v;
  const comp = volCompression(D.closes);
  const series = regimeSeries(ar.series, D.closes, rp, comp);
  const now = series[series.length - 1]?.[1];
  const v = now == null ? null : {
    series, now, level: regimeLevel(now), comp: comp[comp.length - 1][1],
    gap: (D.closes[D.closes.length - 1][1] / rp[rp.length - 1][1] - 1) * 100, odds: regimeOdds(series, D.closes),
  };
  memo = { key, v };
  return v;
}
