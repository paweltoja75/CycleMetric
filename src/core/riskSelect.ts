/**
 * Wybór modelu ryzyka (Ustawienia): Cowen (domyślnie), Power Law albo średnia obu.
 * Jedno miejsce, z którego korzystają: główny odczyt ryzyka, DCA, powiadomienia, wykres i mapa cieplna.
 */
import type { Kline } from './dataClient';
import { cowenRiskSeries, type CowenRisk, type RiskModel } from '../math/cowenRisk';
import { powerLawRiskSeries } from '../math/powerLaw';
import { valueAt, type Point } from '../math/stats';

const DAY = 86_400_000;

const read = <T>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
export const riskModel = (): RiskModel => read<RiskModel>('cm_risk_model', 'cowen');
export const riskSmooth = (): number => read<number>('cm_risk_smooth', 0);
export function setRiskModel(m: RiskModel, smooth: number): void {
  localStorage.setItem('cm_risk_model', JSON.stringify(m));
  localStorage.setItem('cm_risk_smooth', JSON.stringify(smooth));
}

export interface ActiveRisk { model: RiskModel; series: Point[]; last: number; cowen: CowenRisk | null; pl: Point[] }

let memo: { key: string; v: ActiveRisk | null } | null = null;

/** Seria ryzyka wybranego modelu z dziennych zamknięć (z ceną bieżącą) i świec tygodniowych. */
export function activeRisk(daily: Kline[], weekly: Kline[], price?: number, now = Date.now()): ActiveRisk | null {
  const model = riskModel();
  const sm = riskSmooth();
  const key = `${model}|${sm}|${daily.length}|${weekly.length}|${daily.at(-1)?.[0]}|${price ?? ''}`;
  if (memo?.key === key) return memo.v;
  const closes: Point[] = daily.map((k) => [k[0], k[4]]);
  if (price && closes.length) {
    const lastT = closes[closes.length - 1][0];
    if (now - lastT < DAY) closes[closes.length - 1] = [lastT, price];
    else closes.push([now, price]);
  }
  const wk: [number, number][] = weekly.map((k) => [k[0] + 7 * DAY, k[4]] as [number, number]).filter(([t]) => t <= now);
  if (price) wk.push([now, price]);
  const pl = powerLawRiskSeries(wk) as Point[];
  const cw = model === 'pl' ? null : cowenRiskSeries(closes, sm);
  let series: Point[];
  if (model === 'pl' || !cw) series = pl;
  else if (model === 'cowen') series = cw.series;
  else series = cw.series.filter(([t]) => t >= (pl[0]?.[0] ?? Infinity)).map(([t, v]) => [t, (v + (valueAt(pl, t) ?? v)) / 2] as Point);
  const v = series.length ? { model: cw || model === 'pl' ? model : 'pl', series, last: series[series.length - 1][1], cowen: cw, pl } : null;
  memo = { key, v: v as ActiveRisk | null };
  return v as ActiveRisk | null;
}
