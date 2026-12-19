/**
 * Odczyty mierników scenariuszy ekspertów (src/data/scenarioMetrics.json) z danych aplikacji:
 * teraz i 30 dni temu (do strzałki „zbliża się / oddala”). Bez nowych źródeł danych.
 */
import { getData } from '../../core/store';
import { liquidityRisk } from '../../math/compass';
import type { Values } from '../../math/expertScenarios';
import type { Point } from '../../math/stats';
import { liqInput } from '../compass/compassView';
import { summaryNow } from '../risk/summaryNow';

const DAY = 86_400_000;

/** Ostatnia wartość serii nie późniejsza niż t. */
export function at(p: Point[] | undefined, t: number): number | null {
  if (!p?.length) return null;
  for (let i = p.length - 1; i >= 0; i--) if (p[i][0] <= t) return p[i][1];
  return null;
}

/** Zmiana r/r w % na dzień t (wartość z t względem wartości sprzed roku). */
export function yoy(p: Point[] | undefined, t: number): number | null {
  const a = at(p, t), b = at(p, t - 365 * DAY);
  return a == null || b == null || !b ? null : (a / b - 1) * 100;
}

const ratio = (a: number | null, b: number | null) => (a == null || b == null || !b ? null : a / b);

/** Średnia 200 tygodni ceny (z tygodniowych świec) na dzień t. */
function sma200w(t: number): number | null {
  const wk = getData().weekly.filter((k) => k[0] <= t).map((k) => k[4]);
  return wk.length < 200 ? null : wk.slice(-200).reduce((a, b) => a + b, 0) / 200;
}

export function metricValues(daysAgo = 0, now = Date.now()): Values {
  const D = getData();
  const t = now - daysAgo * DAY;
  const M = (id: string) => D.macro?.[id]?.pts;
  const O = (id: string) => D.onchain?.series[id];
  const price = daysAgo ? at(D.closes, t) : D.price ?? at(D.closes, t);
  let liq: number | null = null;
  try { liq = liquidityRisk(liqInput(t), t).total; } catch { liq = null; }
  let sum: number | null = null;
  if (!daysAgo) { try { sum = summaryNow().total; } catch { sum = null; } }
  return {
    btc_cena: price,
    // risk metric i nastroje mają w aplikacji tylko odczyt bieżący
    btc_ryzyko: daysAgo ? null : D.risk ?? null,
    ryzyko_laczne: sum,
    plynnosc_ryzyko: liq,
    fng: daysAgo ? null : D.ext?.fng?.value ?? null,
    mvrv_z: at(O('mvrv-zscore'), t),
    nupl: at(O('nupl'), t),
    puell: at(O('puell-multiple'), t),
    cena_do_sth: ratio(price, at(O('sth-realized-price'), t)),
    cena_do_200w: ratio(price, sma200w(t)),
    btc_dominacja: daysAgo ? null : D.ext?.dom ?? null,
    cpi_rr: yoy(M('CPIAUCSL'), t),
    ppi_rr: yoy(M('PPIFIS'), t),
    bezrobocie: at(M('UNRATE'), t),
    stopa_fed: at(M('DFEDTARU'), t),
    rent_10y: at(M('DGS10'), t),
    realna_10y: at(M('DFII10'), t),
    krzywa_10y2y: at(M('T10Y2Y'), t),
    spread_hy: at(M('BAMLH0A0HYM2'), t),
    dolar: at(M('DTWEXBGS'), t),
    sp500: at(M('SP500'), t),
    m2_rr: yoy(M('M2SL'), t),
    bilans_fed_rr: yoy(M('WALCL'), t),
  };
}
